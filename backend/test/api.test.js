import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openStore } from '../src/db/index.js';
import { createSqliteStore } from '../src/db/sqlite-store.js';
import { createApp } from '../src/app.js';
import { DEMO_PASSWORD } from '../src/db/seed.js';
import { addDays, toIso } from '../src/utils/dates.js';
import { pickupInfo } from '../src/utils/orders.js';
import { CLASS_CAPACITY, HOLIDAYS, ORDER_READY_MINUTES } from '../src/data/catalog.js';
import { emailUpcomingHolidays } from '../src/services/calendar.js';
import { checkEmailDomain } from '../src/services/email-check.js';
import { emailBirthdays } from '../src/services/birthday.js';

/** Premier jour ouvert normalement (ni dimanche, ni férié) à partir de J+n */
function openDay(n) {
  const holidays = new Set(HOLIDAYS.map((h) => h.date));
  let d = addDays(new Date(), n);
  while (d.getDay() === 0 || holidays.has(toIso(d))) d = addDays(d, 1);
  return toIso(d);
}
/** Prochain dimanche (hors jour férié) après J+n */
function sunday(n) {
  const holidays = new Set(HOLIDAYS.map((h) => h.date));
  let d = addDays(new Date(), n);
  while (d.getDay() !== 0 || holidays.has(toIso(d))) d = addDays(d, 1);
  return toIso(d);
}
/** Crée un adhérent (abonnement Basic actif) et renvoie { id, token } */
let registered = 0;
async function newMember(prefix = 'member') {
  const email = `${prefix}${++registered}@gymora.tn`;
  const r = await api(
    'POST',
    '/auth/register',
    { username: prefix, email, gender: 'female', password: 'password123' },
    null,
  );
  assert.equal(r.status, 201);
  return { email, token: r.body.token, id: (await store.findUserByEmail(email)).id };
}
const login = async (email) =>
  (await api('POST', '/auth/login', { email, password: DEMO_PASSWORD }, null)).body.token;

// Tests d'intégration de l'API sur une base SQLite en mémoire (:memory:) : npm test
let server, base, token, store;
/** E-mails « envoyés » pendant les tests (aucun SMTP) */
const outbox = [];
const mailer = { configured: true, send: async (m) => void outbox.push(m) };
/** Vérification des adresses sans DNS : seuls ces domaines « reçoivent » des e-mails */
const MAIL_DOMAINS = ['gymora.tn', 'example.com', 'gmail.com'];
const checkEmail = (email) =>
  checkEmailDomain(email, async (domain) => {
    if (domain === 'nullmx.com') return [{ exchange: '', priority: 0 }];
    if (domain === 'offline.com') throw Object.assign(new Error(), { code: 'ETIMEOUT' });
    if (!MAIL_DOMAINS.includes(domain)) throw Object.assign(new Error(), { code: 'ENOTFOUND' });
    return [{ exchange: `mx.${domain}`, priority: 10 }];
  });

async function api(method, path, body, auth = token) {
  const res = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(auth ? { Authorization: `Bearer ${auth}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

before(async () => {
  store = await openStore({ file: ':memory:' });
  server = createApp(store, { mailer, checkEmail }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

describe('Authentication', () => {
  test('never claims an email was sent when email is not configured', async () => {
    mailer.configured = false;
    try {
      const user = await login('salem@gymora.tn');
      assert.equal((await api('POST', '/auth/2fa/setup', {}, user)).status, 503);
      const r = await api('POST', '/auth/forgot-password', { email: 'salem@gymora.tn' }, null);
      assert.equal(r.status, 503);
    } finally {
      mailer.configured = true;
    }
  });

  test('only accepts email addresses that can receive mail', async () => {
    const register = (email) =>
      api(
        'POST',
        '/auth/register',
        { username: 'X', email, gender: 'male', password: 'password123' },
        null,
      );
    for (const email of ['x@blablabla', 'x@site.a', 'x@-bad-.com', 'x y@gmail.com', 'x@a..com'])
      assert.equal((await register(email)).status, 400, email);
    const unknown = await register('x@blablabla.anything');
    assert.equal(unknown.status, 400);
    assert.equal(unknown.body.error, 'Please enter a valid email address.');
    assert.equal((await register('x@nullmx.com')).status, 400);
    assert.equal((await register('x@offline.com')).status, 503);
    assert.equal(await store.findUserByEmail('x@blablabla.anything'), null);
    assert.equal((await register('real.person+gym@gmail.com')).status, 201);
  });

  test('uses male as the default gender', async () => {
    const r = await api(
      'POST',
      '/auth/register',
      { username: 'X', email: 'default-gender@gmail.com', password: 'password123' },
      null,
    );
    assert.equal(r.status, 201);
    assert.equal(r.body.profile.gender, 'male');
  });

  test('blocks password guessing without blocking other accounts', async () => {
    const { email } = await newMember('guess');
    const attempt = (address, password) =>
      api('POST', '/auth/login', { email: address, password }, null);
    for (let i = 0; i < 4; i++) assert.equal((await attempt(email, 'wrong')).status, 401);
    // une connexion réussie remet le compteur à zéro
    assert.equal((await attempt(email, 'password123')).status, 200);
    const statuses = await Promise.all(
      Array.from({ length: 12 }, async () => (await attempt(email, 'wrong')).status),
    );
    assert.equal(statuses.filter((s) => s === 401).length, 5);
    assert.equal(statuses.filter((s) => s === 429).length, 7);
    const blocked = await attempt(email, 'password123');
    assert.equal(blocked.status, 429);
    assert.match(blocked.body.error, /^Too many attempts\. Please try again in \d+ minutes?\.$/);
    assert.equal((await attempt('salem@gymora.tn', DEMO_PASSWORD)).status, 200);
  });

  test('rejects a wrong password', async () => {
    const r = await api(
      'POST',
      '/auth/login',
      { email: 'hela@gymora.tn', password: 'wrong-password' },
      null,
    );
    assert.equal(r.status, 401);
  });

  test('logs in the demo account', async () => {
    const r = await api(
      'POST',
      '/auth/login',
      { email: 'HELA@gymora.tn', password: DEMO_PASSWORD },
      null,
    );
    assert.equal(r.status, 200);
    assert.equal(r.body.profile.username, 'Hela');
    token = r.body.token;
  });

  test('protects private routes', async () => {
    assert.equal((await api('GET', '/profile', undefined, null)).status, 401);
    assert.equal((await api('GET', '/profile', undefined, 'not-a-jwt')).status, 401);
  });

  test('registers a new member with a Basic plan', async () => {
    const r = await api(
      'POST',
      '/auth/register',
      { username: 'Test', email: 'test@gymora.tn', gender: 'male', password: 'password123' },
      null,
    );
    assert.equal(r.status, 201);
    assert.equal(r.body.profile.gender, 'male');
    const sub = await api('GET', '/subscription', undefined, r.body.token);
    assert.equal(sub.body.planId, 'basic');
  });

  test('refuses duplicate emails and short passwords', async () => {
    const dup = await api(
      'POST',
      '/auth/register',
      { username: 'X', email: 'test@gymora.tn', password: 'password123' },
      null,
    );
    assert.equal(dup.status, 409);
    const short = await api(
      'POST',
      '/auth/register',
      { username: 'X', email: 'x@gymora.tn', password: '123' },
      null,
    );
    assert.equal(short.status, 400);
  });
});

describe('Catalogue', () => {
  test('filters exercises by muscle', async () => {
    const r = await api('GET', '/exercises?muscle=chest');
    assert.equal(r.status, 200);
    assert.ok(r.body.length > 0 && r.body.every((e) => e.muscle === 'chest'));
  });

  test('every exercise has an illustration and "arms" groups biceps and triceps', async () => {
    const all = await api('GET', '/exercises');
    assert.ok(all.body.every((e) => /^images\/exercises\/.+\.webp$/.test(e.image)));
    assert.ok(all.body.some((e) => /^images\/exercises\/female\/.+\.webp$/.test(e.imageFemale)));
    const arms = await api('GET', '/exercises?muscle=arms');
    assert.deepEqual(new Set(arms.body.map((e) => e.muscle)), new Set(['biceps', 'triceps']));
  });

  test('only lists products that have a picture', async () => {
    const r = await api('GET', '/products');
    assert.ok(r.body.length > 0 && r.body.every((p) => p.image));
  });

  test('lists featured products and plans', async () => {
    const products = await api('GET', '/products?featured=true');
    assert.ok(products.body.every((p) => p.featured));
    const plans = await api('GET', '/plans');
    assert.deepEqual(
      plans.body.plans.map((p) => p.id),
      ['basic', 'pro', 'elite'],
    );
  });
});

describe('Member area', () => {
  test('updates the profile and validates input', async () => {
    const ok = await api('PUT', '/profile', {
      weightKg: 60,
      addresses: [{ label: 'Work', line1: '1 Av. Habib Bourguiba', city: 'Tunis' }],
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.weightKg, 60);
    assert.equal(ok.body.addresses[0].label, 'Work');
    assert.equal((await api('PUT', '/profile', { gender: 'robot' })).status, 400);
    assert.equal((await api('PUT', '/profile', { email: 'salem@gymora.tn' })).status, 409);
  });

  test('toggles a favorite exercise', async () => {
    assert.equal((await api('PUT', '/favorites/e3')).status, 204);
    assert.ok((await api('GET', '/favorites')).body.includes('e3'));
    assert.equal((await api('DELETE', '/favorites/e3')).status, 204);
    assert.ok(!(await api('GET', '/favorites')).body.includes('e3'));
    assert.equal((await api('PUT', '/favorites/unknown')).status, 404);
  });

  test('books a session, refuses a double booking, then cancels it', async () => {
    const date = openDay(30);
    const first = await api('POST', '/sessions', { type: 'crossfit', date, hour: 18 });
    assert.equal(first.status, 201);
    assert.equal((await api('POST', '/sessions', { type: 'abs', date, hour: 18 })).status, 409);
    assert.equal((await api('POST', '/sessions', { type: 'abs', date, hour: 23 })).status, 400);
    assert.equal(
      (await api('POST', '/sessions', { type: 'abs', date: '2020-01-01', hour: 10 })).status,
      400,
    );
    assert.equal((await api('DELETE', `/sessions/${first.body.id}`)).status, 204);
    assert.equal((await api('DELETE', `/sessions/${first.body.id}`)).status, 404);
  });

  test('updates and removes the profile picture', async () => {
    const avatarUrl = 'data:image/webp;base64,UklGRg==';
    assert.equal((await api('PUT', '/profile', { avatarUrl })).body.avatarUrl, avatarUrl);
    assert.equal((await api('GET', '/profile')).body.avatarUrl, avatarUrl);
    assert.equal((await api('PUT', '/profile', { avatarUrl: 'javascript:alert(1)' })).status, 400);
    assert.equal((await api('PUT', '/profile', { avatarUrl: '' })).body.avatarUrl, '');
  });

  test('sets a preferred coach and validates it', async () => {
    const coaches = await api('GET', '/coaches');
    assert.equal(coaches.body.length, 4);
    assert.ok(coaches.body.every((c) => c.bio.length > 0));
    const ok = await api('PUT', '/profile', { preferredCoachId: 'c1' });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.preferredCoachId, 'c1');
    assert.equal((await api('PUT', '/profile', { preferredCoachId: 'c99' })).status, 400);
    assert.equal((await api('PUT', '/profile', { preferredCoachId: 'x' })).status, 400);
  });

  test('books a private coach: preferred coach by default, no double booking of a coach', async () => {
    const date = openDay(31);
    // sans coachId : le coach préféré (c1) est utilisé
    const mine = await api('POST', '/sessions', { type: 'private-coach', date, hour: 9 });
    assert.equal(mine.status, 201);
    assert.equal(mine.body.coachId, 'c1');
    // un autre adhérent ne peut pas réserver le même coach sur le même créneau…
    const other = (
      await api('POST', '/auth/login', { email: 'salem@gymora.tn', password: DEMO_PASSWORD }, null)
    ).body.token;
    const clash = await api(
      'POST',
      '/sessions',
      { type: 'private-coach', date, hour: 9, coachId: 'c1' },
      other,
    );
    assert.equal(clash.status, 409);
    assert.match(clash.body.error, /Mira/);
    // … mais peut réserver un autre coach sur ce créneau
    const free = await api(
      'POST',
      '/sessions',
      { type: 'private-coach', date, hour: 9, coachId: 'c2' },
      other,
    );
    assert.equal(free.status, 201);
    // créneaux occupés du coach
    const busy = await api('GET', `/sessions/coach-busy?coach=c1&from=${date}&to=${date}`);
    assert.deepEqual(busy.body, [{ date, hour: 9 }]);
    assert.equal(
      (await api('GET', `/sessions/coach-busy?coach=c99&from=${date}&to=${date}`)).status,
      404,
    );
    assert.equal(
      (await api('POST', '/sessions', { type: 'private-coach', date, hour: 10, coachId: 'c99' }))
        .status,
      400,
    );
  });

  test('a chosen plan stays pending until it is paid at the reception', async () => {
    const before = await api('GET', '/subscription');
    const r = await api('PUT', '/subscription', { planId: 'elite', billing: 'yearly' });
    assert.equal(r.status, 200);
    assert.equal(r.body.planId, before.body.planId); // formule active inchangée
    assert.equal(r.body.pending.planId, 'elite');
    assert.equal(r.body.pending.price, 144); // 180 DT - 20 %
    assert.equal(r.body.pending.amountDue, 144 * 12);
    const cancelled = await api('DELETE', '/subscription/pending');
    assert.equal(cancelled.body.pending, null);
  });

  test('computes the order total on the server', async () => {
    const r = await api('POST', '/orders', {
      items: [
        { productId: 'p1', qty: 2 },
        { productId: 'p13', qty: 1 },
      ],
    });
    assert.equal(r.status, 201);
    assert.equal(r.body.total, 259 * 2 + 8);
    // retrait à la salle : en préparation, prête après le délai simulé, avec un code de retrait
    assert.equal(r.body.status, 'preparing');
    assert.match(r.body.pickupCode, /^GYM-\d{4}$/);
    assert.equal(
      new Date(r.body.readyAt) - new Date(r.body.createdAt),
      ORDER_READY_MINUTES * 60_000,
    );
    const later = new Date(Date.parse(r.body.readyAt) + 1000);
    assert.equal(pickupInfo(r.body.id, r.body.createdAt, later).status, 'ready');
    assert.equal((await api('POST', '/orders', { items: [] })).status, 400);
    // produit retiré du catalogue (pas de photo) : refusé
    assert.equal(
      (await api('POST', '/orders', { items: [{ productId: 'p15', qty: 1 }] })).status,
      400,
    );
    assert.equal((await api('GET', '/orders')).body.length, 1);
  });

  test('sends a message to support and lists it', async () => {
    assert.equal(
      (
        await api('POST', '/contact', {
          topic: 'other',
          subject: 'Hello',
          body: 'A long enough message.',
        })
      ).status,
      400,
    );
    assert.equal(
      (await api('POST', '/contact', { topic: 'general', subject: 'Hi', body: 'short' })).status,
      400,
    );
    const r = await api('POST', '/contact', {
      topic: 'booking',
      subject: 'Change my slot',
      body: 'Can I move my CrossFit session?',
    });
    assert.equal(r.status, 201);
    assert.equal(r.body.status, 'open');
    const list = await api('GET', '/contact');
    assert.equal(list.body.length, 1);
    assert.equal(list.body[0].subject, 'Change my slot');
  });

  test('accepts feedback and issues reported at the gym', async () => {
    for (const topic of ['feedback', 'facility']) {
      const r = await api('POST', '/contact', {
        topic,
        subject: topic === 'feedback' ? 'Great new classes' : 'Broken treadmill',
        body: 'Sharing this with the reception desk.',
      });
      assert.equal(r.status, 201);
      assert.equal(r.body.topic, topic);
    }
  });

  test('changes the password', async () => {
    assert.equal(
      (await api('PUT', '/auth/password', { currentPassword: 'bad', newPassword: 'newpassword1' }))
        .status,
      400,
    );
    assert.equal(
      (
        await api('PUT', '/auth/password', {
          currentPassword: DEMO_PASSWORD,
          newPassword: 'newpassword1',
        })
      ).status,
      200,
    );
    const login = await api(
      'POST',
      '/auth/login',
      { email: 'hela@gymora.tn', password: 'newpassword1' },
      null,
    );
    assert.equal(login.status, 200);
  });

  test('log out from all devices revokes existing tokens', async () => {
    assert.equal((await api('POST', '/auth/logout-all')).status, 204);
    assert.equal((await api('GET', '/profile')).status, 401);
  });
});

// Les suites suivantes utilisent le compte de Salem (celui de Hela a changé de mot de passe plus haut)
describe('Opening hours and calendar', () => {
  before(async () => {
    token = await login('salem@gymora.tn');
  });

  test('publishes opening hours and Tunisian holidays (Aïds closed)', async () => {
    const r = await api('GET', '/calendar', undefined, null);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.openingHours.sunday, { open: 7, close: 15 });
    const aid = r.body.days.find((d) => d.date === '2027-03-09');
    assert.match(aid.name, /Fitr/);
    assert.equal(aid.openHour, null);
    const labour = r.body.days.find((d) => d.date === '2027-05-01');
    assert.deepEqual([labour.openHour, labour.closeHour], [7, 20]);
  });

  test('refuses sessions outside the opening hours', async () => {
    const sun = sunday(14);
    assert.equal(
      (await api('POST', '/sessions', { type: 'abs', date: sun, hour: 15 })).status,
      400,
    );
    const ok = await api('POST', '/sessions', { type: 'abs', date: sun, hour: 14 });
    assert.equal(ok.status, 201);
    await api('DELETE', `/sessions/${ok.body.id}`);
    const weekday = openDay(14);
    assert.equal(
      (await api('POST', '/sessions', { type: 'abs', date: weekday, hour: 7 })).status,
      201,
    );
    assert.equal(
      (await api('POST', '/sessions', { type: 'abs', date: weekday, hour: 22 })).status,
      400,
    );
  });
});

describe('Staff roles', () => {
  let reception, coach;
  before(async () => {
    reception = await login('reception@gymora.tn');
    coach = await login('mira@gymora.tn'); // coach c1
  });

  test('each role only reaches its own API', async () => {
    assert.equal((await api('GET', '/reception/overview')).status, 403);
    assert.equal((await api('GET', '/coach/members')).status, 403);
    assert.equal((await api('GET', '/sessions', undefined, reception)).status, 403);
    assert.equal((await api('GET', '/sessions', undefined, coach)).status, 403);
    const profile = await api('GET', '/profile', undefined, coach);
    assert.equal(profile.body.role, 'coach');
    assert.equal(profile.body.coachId, 'c1');
  });

  test('reception activates a pending plan once it is paid', async () => {
    await api('PUT', '/subscription', { planId: 'elite', billing: 'monthly' });
    const overview = await api('GET', '/reception/overview', undefined, reception);
    const member = overview.body.pending.find((m) => m.email === 'salem@gymora.tn');
    assert.ok(member, 'pending request listed');
    const paid = await api(
      'POST',
      `/reception/members/${member.id}/payment`,
      { planId: 'elite', billing: 'monthly' },
      reception,
    );
    assert.equal(paid.status, 200);
    assert.equal(paid.body.paid, 180);
    const sub = await api('GET', '/subscription');
    assert.equal(sub.body.planId, 'elite');
    assert.equal(sub.body.pending, null);
    const notes = await api('GET', '/notifications');
    assert.ok(notes.body.items.some((n) => n.title === 'Your Elite plan is active'));
  });

  test('a closure cancels the booked sessions and notifies members', async () => {
    const date = openDay(20);
    const s = await api('POST', '/sessions', { type: 'crossfit', date, hour: 12 });
    assert.equal(s.status, 201);
    const closure = await api(
      'POST',
      '/reception/calendar',
      { from: date, kind: 'closure', name: 'Maintenance', closed: true },
      reception,
    );
    assert.equal(closure.status, 201);
    assert.ok(closure.body.cancelled >= 1);
    assert.ok(!(await api('GET', '/sessions')).body.some((x) => x.id === s.body.id));
    const notes = (await api('GET', '/notifications')).body.items;
    assert.ok(notes.some((n) => n.kind === 'closure' && /cancelled automatically/.test(n.body)));
    assert.equal((await api('POST', '/sessions', { type: 'abs', date, hour: 10 })).status, 400);
    // retour aux horaires habituels
    assert.equal(
      (await api('DELETE', `/reception/calendar/${date}`, undefined, reception)).status,
      204,
    );
    const back = await api('POST', '/sessions', { type: 'abs', date, hour: 10 });
    assert.equal(back.status, 201);
    await api('DELETE', `/sessions/${back.body.id}`);
  });

  test('coach sees bookings, blocks slots and cancels a session', async () => {
    const date = openDay(25);
    const booked = await api('POST', '/sessions', {
      type: 'private-coach',
      date,
      hour: 16,
      coachId: 'c1',
    });
    assert.equal(booked.status, 201);
    const sched = await api('GET', `/coach/schedule?from=${date}&to=${date}`, undefined, coach);
    assert.equal(sched.body.sessions[0].member.name, 'Salem Jabnoun');
    const members = await api('GET', '/coach/members', undefined, coach);
    assert.ok(members.body.some((m) => m.name === 'Salem Jabnoun'));
    // un créneau bloqué n'est plus réservable
    const block = await api('POST', '/coach/blocks', { date, hours: [17] }, coach);
    assert.equal(block.status, 201);
    const clash = await api('POST', '/sessions', {
      type: 'private-coach',
      date,
      hour: 17,
      coachId: 'c1',
    });
    assert.equal(clash.status, 409);
    assert.equal(
      (await api('PATCH', `/coach/sessions/${booked.body.id}`, { attendance: 'attended' }, coach))
        .status,
      400,
    );
    assert.equal(
      (await api('DELETE', `/coach/sessions/${booked.body.id}`, { reason: 'Sick' }, coach)).status,
      204,
    );
    const notes = (await api('GET', '/notifications')).body.items;
    assert.ok(notes.some((n) => n.title === 'Private session cancelled' && /Sick/.test(n.body)));
  });

  test('coach edits the public profile', async () => {
    const r = await api(
      'PUT',
      '/coach/profile',
      { specialty: 'Yoga & Pilates', bio: 'New bio.' },
      coach,
    );
    assert.equal(r.status, 200);
    const list = await api('GET', '/coaches', undefined, null);
    assert.equal(list.body.find((c) => c.id === 'c1').specialty, 'Yoga & Pilates');
  });

  test('reception marks an order collected and replies to a message', async () => {
    const order = await api('POST', '/orders', { items: [{ productId: 'p9', qty: 1 }] });
    const collected = await api(
      'POST',
      `/reception/orders/${order.body.id}/collect`,
      undefined,
      reception,
    );
    assert.equal(collected.body.status, 'collected');
    assert.equal(
      (await api('POST', `/reception/orders/${order.body.id}/collect`, undefined, reception))
        .status,
      409,
    );
    const msg = await api('POST', '/contact', {
      topic: 'general',
      subject: 'Parking',
      body: 'Is there a parking nearby?',
    });
    const reply = await api(
      'POST',
      `/reception/messages/${msg.body.id}/reply`,
      { reply: 'Yes, behind the gym.' },
      reception,
    );
    assert.equal(reply.body.status, 'answered');
    const mine = (await api('GET', '/contact')).body.find((m) => m.id === msg.body.id);
    assert.equal(mine.reply, 'Yes, behind the gym.');
  });

  test('reception registers a walk-in member with a paid plan', async () => {
    const r = await api(
      'POST',
      '/reception/members',
      {
        firstName: 'Walk',
        lastName: 'In',
        email: 'walkin@gymora.tn',
        planId: 'elite',
        billing: 'monthly',
      },
      reception,
    );
    assert.equal(r.status, 201);
    assert.equal(r.body.member.subscription.planId, 'elite');
    const loginRes = await api(
      'POST',
      '/auth/login',
      { email: 'walkin@gymora.tn', password: r.body.tempPassword },
      null,
    );
    assert.equal(loginRes.status, 200);
  });
});

describe('Password reset by email', () => {
  const email = 'youssef@gymora.tn';
  const linkToken = () => outbox.at(-1).text.match(/token=([\w-]+)/)[1];

  test('sends nothing for unknown addresses but answers the same', async () => {
    const before = outbox.length;
    const r = await api('POST', '/auth/forgot-password', { email: 'nobody@gymora.tn' }, null);
    assert.equal(r.status, 200);
    assert.match(r.body.message, /If an account exists/);
    assert.equal(outbox.length, before);
  });

  test('emails a one-time link that sets a new password and logs other sessions out', async () => {
    const old = await login(email);
    const r = await api('POST', '/auth/forgot-password', { email }, null);
    assert.equal(r.status, 200);
    const mail = outbox.at(-1);
    assert.equal(mail.to, email);
    assert.match(mail.html, /reset-password\?token=/);

    // un second envoi immédiat est ignoré (anti-spam) : le lien reste le même
    await api('POST', '/auth/forgot-password', { email }, null);
    assert.equal(outbox.at(-1), mail);

    const t = linkToken();
    assert.equal(
      (await api('POST', '/auth/reset-password/verify', { token: t }, null)).status,
      204,
    );
    assert.equal(
      (await api('POST', '/auth/reset-password', { token: t, password: 'short' }, null)).status,
      400,
    );
    const ok = await api(
      'POST',
      '/auth/reset-password',
      { token: t, password: 'new-pass-123' },
      null,
    );
    assert.equal(ok.status, 200);

    // ancien jeton de connexion révoqué, nouveau mot de passe accepté, lien inutilisable
    assert.equal((await api('GET', '/profile', undefined, old)).status, 401);
    const relog = await api('POST', '/auth/login', { email, password: 'new-pass-123' }, null);
    assert.equal(relog.status, 200);
    const again = await api(
      'POST',
      '/auth/reset-password',
      { token: t, password: 'other-pass-1' },
      null,
    );
    assert.equal(again.status, 400);
  });

  test('rejects unknown tokens', async () => {
    const r = await api('POST', '/auth/reset-password/verify', { token: 'nope' }, null);
    assert.equal(r.status, 400);
  });
});

describe('Group class capacity', () => {
  test('a CrossFit class is full once it reaches its capacity', async () => {
    const date = openDay(30);
    const hour = 18;
    for (let i = 0; i < CLASS_CAPACITY.crossfit; i++) {
      const id = await store.createUser({
        email: `crowd${i}@gymora.tn`,
        passwordHash: 'x',
        profile: { ...(await store.getProfile(1)), addresses: [] },
      });
      await store.createSession(id, { type: 'crossfit', date, hour });
    }
    const me = await newMember('late');
    const full = await api('POST', '/sessions', { type: 'crossfit', date, hour }, me.token);
    assert.equal(full.status, 409);
    assert.match(full.body.error, /full/);
    // un autre cours au même créneau reste ouvert
    const abs = await api('POST', '/sessions', { type: 'abs', date, hour }, me.token);
    assert.equal(abs.status, 201);
    const occ = await api('GET', `/sessions/classes?from=${date}&to=${date}`, undefined, me.token);
    assert.equal(occ.status, 200);
    assert.deepEqual(occ.body.capacity, CLASS_CAPACITY);
    const slot = occ.body.slots.find((s) => s.type === 'crossfit' && s.hour === hour);
    assert.equal(slot.count, CLASS_CAPACITY.crossfit);
    for (let i = 0; i < CLASS_CAPACITY.crossfit; i++)
      await store.deleteUser((await store.findUserByEmail(`crowd${i}@gymora.tn`)).id);
  });
});

describe('Emails to members', () => {
  let reception;
  before(async () => {
    reception = await login('reception@gymora.tn');
  });

  test('reception emails an announcement to every member', async () => {
    assert.equal(
      (await api('POST', '/reception/announcements', { subject: 'Hi', message: 'x' }, reception))
        .status,
      400,
    );
    const before = outbox.length;
    const r = await api(
      'POST',
      '/reception/announcements',
      { subject: 'CrossFit challenge', message: 'Join our CrossFit challenge on Saturday!' },
      reception,
    );
    assert.equal(r.status, 201);
    const members = (await store.listMemberContacts()).length;
    assert.equal(r.body.notified, members);
    assert.equal(r.body.emailed, members);
    assert.equal(outbox.length - before, members);
    assert.equal(outbox.at(-1).subject, 'CrossFit challenge');
  });

  test('a closure is emailed to members', async () => {
    const date = openDay(40);
    const r = await api(
      'POST',
      '/reception/calendar',
      { from: date, kind: 'closure', name: 'Floor renovation', closed: true },
      reception,
    );
    assert.equal(r.status, 201);
    assert.equal(r.body.emailed, (await store.listMemberContacts()).length);
    assert.match(outbox.at(-1).subject, /Gym closed/);
    await api('DELETE', `/reception/calendar/${date}`, undefined, reception);
  });

  test('upcoming holidays are emailed once, consecutive days in one email', async () => {
    const eid = HOLIDAYS.find((h) => h.date === '2027-03-09');
    assert.ok(eid?.closed);
    const now = new Date(2027, 2, 5, 9); // 4 jours avant l'Aïd el-Fitr (2 jours fermés)
    const before = outbox.length;
    const sent = await emailUpcomingHolidays(store, mailer, now);
    assert.equal(sent, (await store.listMemberContacts()).length);
    assert.equal(outbox.length - before, sent);
    assert.match(outbox.at(-1).subject, /Gym closed from .*Mar 2027 to .*Mar 2027/);
    assert.equal(await emailUpcomingHolidays(store, mailer, now), 0);
  });
});

describe('Account deletion', () => {
  test('a member deletes their own account with their password', async () => {
    const me = await newMember('leaver');
    const date = openDay(12);
    const s = await api(
      'POST',
      '/sessions',
      { type: 'private-coach', date, hour: 16, coachId: 'c4' },
      me.token,
    );
    assert.equal(s.status, 201);
    assert.equal((await api('DELETE', '/profile', { password: 'wrong' }, me.token)).status, 400);
    assert.equal(
      (await api('DELETE', '/profile', { password: 'password123' }, me.token)).status,
      204,
    );
    assert.equal(await store.getProfile(me.id), null);
    assert.equal((await api('GET', '/profile', undefined, me.token)).status, 401);
    const relog = await api(
      'POST',
      '/auth/login',
      { email: me.email, password: 'password123' },
      null,
    );
    assert.equal(relog.status, 401);
    // le coach de la séance privée est prévenu
    const coach = await login('youssef@gymora.tn').catch(() => null);
    if (coach) {
      const notes = (await api('GET', '/notifications', undefined, coach)).body.items;
      assert.ok(notes.some((n) => n.title === 'Session cancelled: account closed'));
    }
    assert.match(outbox.at(-1).subject, /account has been deleted/);
  });

  test('staff accounts cannot delete themselves', async () => {
    const coach = await login('mira@gymora.tn');
    assert.equal((await api('DELETE', '/profile', { password: DEMO_PASSWORD }, coach)).status, 403);
  });

  test('reception deletes a member account', async () => {
    const reception = await login('reception@gymora.tn');
    const m = await newMember('closed');
    assert.equal(
      (await api('DELETE', `/reception/members/${m.id}`, undefined, reception)).status,
      204,
    );
    const list = (await api('GET', '/reception/members', undefined, reception)).body;
    assert.ok(!list.some((x) => x.id === m.id));
    assert.equal(
      (await api('DELETE', `/reception/members/${m.id}`, undefined, reception)).status,
      404,
    );
  });

  test('the receptionist has no username or gender to change', async () => {
    const reception = await login('reception@gymora.tn');
    const before = (await api('GET', '/profile', undefined, reception)).body;
    const r = await api(
      'PUT',
      '/profile',
      { username: 'Someone', gender: 'male', phone: '+216 71 111 111' },
      reception,
    );
    assert.equal(r.status, 200);
    assert.equal(r.body.username, before.username);
    assert.equal(r.body.gender, before.gender);
    assert.equal(r.body.phone, '+216 71 111 111');
  });
});

describe('Birthday protein bar', () => {
  const today = new Date();
  const birthday = `2000-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  test('an active member claims a free protein bar on their birthday', async () => {
    const me = await newMember('bday');
    assert.equal((await api('GET', '/birthday', undefined, me.token)).body.birthday, false);
    assert.equal((await api('POST', '/birthday/claim', {}, me.token)).status, 400);
    await api('PUT', '/profile', { birthDate: birthday }, me.token);
    const status = (await api('GET', '/birthday', undefined, me.token)).body;
    assert.equal(status.birthday, true);
    assert.equal(status.eligible, true);
    assert.equal(
      Date.parse(status.availableUntil) -
        new Date(today.getFullYear(), today.getMonth(), today.getDate()),
      48 * 3600_000,
    );
    const claim = await api('POST', '/birthday/claim', {}, me.token);
    assert.equal(claim.status, 201);
    assert.match(claim.body.reward.code, /^BDAY-[A-Z0-9]{5}$/);
    const again = await api('POST', '/birthday/claim', {}, me.token);
    assert.equal(again.status, 200);
    assert.equal(again.body.reward.code, claim.body.reward.code);
    // notification d'anniversaire (une seule fois)
    const notes = (await api('GET', '/notifications', undefined, me.token)).body.items;
    assert.equal(notes.filter((n) => n.kind === 'birthday').length, 1);

    // l'accueil remet la barre protéinée
    const reception = await login('reception@gymora.tn');
    const overview = (await api('GET', '/reception/overview', undefined, reception)).body;
    assert.ok(overview.birthdayRewards.some((r) => r.code === claim.body.reward.code));
    const code = claim.body.reward.code;
    assert.equal(
      (await api('POST', `/reception/birthday-rewards/${code}/redeem`, {}, reception)).status,
      200,
    );
    assert.equal(
      (await api('POST', `/reception/birthday-rewards/${code}/redeem`, {}, reception)).status,
      409,
    );
    assert.ok((await api('GET', '/birthday', undefined, me.token)).body.reward.redeemedAt);
  });

  test('an expired membership cannot claim, and birthday emails are sent once', async () => {
    const me = await newMember('expired');
    await api('PUT', '/profile', { birthDate: birthday }, me.token);
    await store.setSubscription(me.id, {
      planId: 'basic',
      billing: 'monthly',
      nextBilling: new Date(Date.now() - 86_400_000).toISOString(),
    });
    const status = (await api('GET', '/birthday', undefined, me.token)).body;
    assert.equal(status.birthday, true);
    assert.equal(status.eligible, false);
    assert.equal((await api('POST', '/birthday/claim', {}, me.token)).status, 403);
    // e-mail aux adhérents actifs dont c'est l'anniversaire (pas à celui dont l'abonnement a expiré)
    const before = outbox.length;
    const sent = await emailBirthdays(store, mailer);
    const to = outbox.slice(before).map((m) => m.to);
    assert.equal(to.length, sent);
    assert.ok(to.some((t) => t.startsWith('bday')));
    assert.ok(!to.includes(me.email));
    assert.match(outbox.at(-1).subject, /Happy birthday/);
    assert.equal(await emailBirthdays(store, mailer), 0);
  });
});

describe('Two-factor authentication', () => {
  const lastCode = () => outbox.at(-1).subject.match(/^(\d{6}) /)[1];

  test('is enabled with a code sent by email, then asked at every login', async () => {
    const me = await newMember('secure');
    // le simple profil ne permet pas de l'activer
    await api('PUT', '/profile', { twoFactor: true }, me.token);
    assert.equal((await api('GET', '/profile', undefined, me.token)).body.twoFactor, false);

    const setup = await api('POST', '/auth/2fa/setup', {}, me.token);
    assert.equal(setup.status, 200);
    assert.match(setup.body.email, /^se\*+@gymora\.tn$/);
    const code = lastCode();
    const wrong = await api(
      'POST',
      '/auth/2fa/enable',
      { challenge: setup.body.challenge, code: code === '000000' ? '111111' : '000000' },
      me.token,
    );
    assert.equal(wrong.status, 400);
    assert.match(wrong.body.error, /4 attempts left/);
    const on = await api(
      'POST',
      '/auth/2fa/enable',
      { challenge: setup.body.challenge, code },
      me.token,
    );
    assert.equal(on.status, 200);
    assert.equal(on.body.twoFactor, true);

    // connexion : mot de passe, puis code
    const step1 = await api(
      'POST',
      '/auth/login',
      { email: me.email, password: 'password123' },
      null,
    );
    assert.equal(step1.status, 200);
    assert.equal(step1.body.twoFactor, true);
    assert.equal(step1.body.token, undefined);
    assert.equal(
      (await api('POST', '/auth/login/resend', { challenge: step1.body.challenge }, null)).status,
      429,
    );
    const ok = await api(
      'POST',
      '/auth/login/verify',
      { challenge: step1.body.challenge, code: lastCode() },
      null,
    );
    assert.equal(ok.status, 200);
    assert.ok(ok.body.token);
    // un code ne sert qu'une fois
    assert.equal(
      (
        await api(
          'POST',
          '/auth/login/verify',
          { challenge: step1.body.challenge, code: '123456' },
          null,
        )
      ).status,
      400,
    );
    me.token = ok.body.token;
  });

  test('locks the attempt after 5 wrong codes', async () => {
    const me = await newMember('locked');
    const setup = await api('POST', '/auth/2fa/setup', {}, me.token);
    await api(
      'POST',
      '/auth/2fa/enable',
      { challenge: setup.body.challenge, code: lastCode() },
      me.token,
    );
    const step1 = await api(
      'POST',
      '/auth/login',
      { email: me.email, password: 'password123' },
      null,
    );
    const good = lastCode();
    const bad = good === '999999' ? '999998' : '999999';
    for (let i = 0; i < 5; i++)
      assert.equal(
        (
          await api(
            'POST',
            '/auth/login/verify',
            { challenge: step1.body.challenge, code: bad },
            null,
          )
        ).status,
        400,
      );
    const locked = await api(
      'POST',
      '/auth/login/verify',
      { challenge: step1.body.challenge, code: good },
      null,
    );
    assert.equal(locked.status, 429);

    // désactivation : mot de passe requis
    assert.equal(
      (await api('POST', '/auth/2fa/disable', { password: 'nope' }, me.token)).status,
      400,
    );
    const off = await api('POST', '/auth/2fa/disable', { password: 'password123' }, me.token);
    assert.equal(off.body.twoFactor, false);
    const direct = await api(
      'POST',
      '/auth/login',
      { email: me.email, password: 'password123' },
      null,
    );
    assert.ok(direct.body.token);
  });
});

describe('Database upgrade', () => {
  test('keeps old messages and accepts the new topics', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'gymora-'));
    const file = join(dir, 'old.db');
    // base d'une version précédente : table messages avec l'ancienne liste de sujets
    const old = new DatabaseSync(file);
    old.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE);
      CREATE TABLE messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        topic TEXT NOT NULL CHECK (topic IN ('general','booking','subscription','order','technical')),
        subject TEXT NOT NULL, body TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered')),
        created_at TEXT NOT NULL);
      INSERT INTO users (email) VALUES ('old@gymora.tn');
      INSERT INTO messages (user_id, topic, subject, body, created_at)
        VALUES (1, 'general', 'Old one', 'Sent before the upgrade', '2026-01-01T10:00:00Z');`);
    old.close();
    const upgraded = createSqliteStore(file);
    try {
      await upgraded.init();
      await upgraded.createMessage(1, {
        topic: 'facility',
        subject: 'Leak',
        body: 'Water near lockers',
      });
      const subjects = (await upgraded.listMessages(1)).map((m) => m.subject).sort();
      assert.deepEqual(subjects, ['Leak', 'Old one']);
    } finally {
      await upgraded.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
