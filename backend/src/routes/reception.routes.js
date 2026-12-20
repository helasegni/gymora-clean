import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { addDays, isIsoDate, toIso, fromIso } from '../utils/dates.js';
import { hashPassword } from '../utils/password.js';
import { EMAIL_RE, HttpError, defaultProfile } from '../utils/validate.js';
import { announceDays, formatDay } from '../services/calendar.js';
import { emailMembers } from '../services/announcements.js';
import { deleteMemberAccount } from '../services/accounts.js';
import { amountDue, isExpired, priceOf } from '../utils/pricing.js';

const MAX_CLOSURE_DAYS = 62;

/**
 * /api/reception : interface de l'accueil
 * (adhérents et abonnements, commandes à retirer, messages, calendrier de la salle).
 */
export function receptionRoutes(store, mailer, checkEmail) {
  const r = Router();

  /** Adhérent enrichi : prix de la formule et montant de la demande en attente */
  async function withPrices(m) {
    const plans = await store.listPlans();
    const sub = m.subscription;
    return {
      ...m,
      subscription: sub && {
        ...sub,
        price: priceOf(plans, sub.planId, sub.billing),
        expired: isExpired(sub),
        pending: sub.pending && {
          ...sub.pending,
          amountDue: amountDue(plans, sub.pending.planId, sub.pending.billing),
        },
      },
    };
  }
  async function member(id) {
    const m = await store.getMember(Number(id));
    if (!m) throw new HttpError(404, 'Member not found.');
    return m;
  }

  // GET /api/reception/overview : tableau de bord de l'accueil
  r.get('/overview', async (_req, res) => {
    const today = toIso(new Date());
    const soon = addDays(new Date(), 7);
    const members = await Promise.all((await store.listMembers()).map(withPrices));
    const orders = await store.listAllOrders();
    const messages = await store.listAllMessages();
    res.json({
      members: members.length,
      activeMembers: members.filter((m) => m.subscription && !m.subscription.expired).length,
      pending: members.filter((m) => m.subscription?.pending),
      expiring: members.filter(
        (m) => m.subscription && new Date(m.subscription.nextBilling) <= soon,
      ),
      ordersReady: orders.filter((o) => o.status === 'ready'),
      ordersPreparing: orders.filter((o) => o.status === 'preparing').length,
      openMessages: messages.filter((m) => m.status === 'open').length,
      todaySessions: (await store.listSessionsOn(today)).length,
      upcomingDays: await store.listGymDays(today, toIso(addDays(new Date(), 45))),
      birthdayRewards: await activeRewards(),
    });
  });

  /** Cadeaux d'anniversaire réclamés, pas encore remis et encore valables */
  async function activeRewards() {
    const now = new Date().toISOString();
    return (await store.listBirthdayRewards()).filter((r) => !r.redeemedAt && r.expiresAt > now);
  }

  // ----- Cadeaux d'anniversaire
  // GET /api/reception/birthday-rewards : cadeaux à remettre
  r.get('/birthday-rewards', async (_req, res) => {
    res.json(await activeRewards());
  });

  // POST /api/reception/birthday-rewards/:code/redeem : barre protéinée remise à l'adhérent
  r.post('/birthday-rewards/:code/redeem', async (req, res) => {
    const code = String(req.params.code).toUpperCase();
    const reward = await store.findBirthdayReward(code);
    if (!reward) throw new HttpError(404, 'Unknown birthday code.');
    if (reward.redeemedAt) throw new HttpError(409, 'This gift was already handed over.');
    if (reward.expiresAt <= new Date().toISOString())
      throw new HttpError(410, 'This birthday gift has expired (48 hours after the birthday).');
    await store.redeemBirthdayReward(code);
    await store.notify([reward.userId], {
      kind: 'birthday',
      title: 'Enjoy your protein bar! 🎉',
      body: 'Your birthday gift was handed over at the reception. Happy training!',
      link: '/dashboard',
    });
    res.json({ ...reward, userId: undefined, redeemedAt: new Date().toISOString() });
  });

  // ----- Adhérents et abonnements
  // GET /api/reception/members
  r.get('/members', async (_req, res) => {
    res.json(await Promise.all((await store.listMembers()).map(withPrices)));
  });

  // POST /api/reception/members  { firstName, lastName, email, phone, gender, planId, billing }
  // Inscription au comptoir : formule payée sur place, mot de passe provisoire remis à l'adhérent
  r.post('/members', async (req, res) => {
    const b = req.body ?? {};
    const firstName = String(b.firstName ?? '').trim();
    const lastName = String(b.lastName ?? '').trim();
    const email = String(b.email ?? '')
      .trim()
      .toLowerCase();
    const phone = String(b.phone ?? '').trim();
    if (!firstName || firstName.length > 60) throw new HttpError(400, 'First name is required.');
    if (lastName.length > 60) throw new HttpError(400, 'Last name is too long.');
    if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Please enter a valid email address.');
    if (phone.length > 30) throw new HttpError(400, 'Phone number is too long.');
    if (await store.findUserByEmail(email))
      throw new HttpError(409, 'An account already exists with this email.');
    await checkEmail(email);
    const { planId, billing } = await checkPlan(store, b.planId, b.billing);

    const tempPassword = randomBytes(9).toString('base64url');
    const id = await store.createUser({
      email,
      passwordHash: await hashPassword(tempPassword),
      profile: {
        ...defaultProfile(),
        username: firstName,
        firstName,
        lastName,
        email,
        phone,
        gender: b.gender === 'female' ? 'female' : 'male',
      },
    });
    await store.setSubscription(id, {
      planId,
      billing,
      nextBilling: addDays(new Date(), billing === 'yearly' ? 365 : 30).toISOString(),
    });
    res.status(201).json({ member: await withPrices(await member(id)), tempPassword });
  });

  // POST /api/reception/members/:id/payment  { planId, billing }
  // Paiement reçu à l'accueil : active la formule (ou la renouvelle) et prévient l'adhérent
  r.post('/members/:id/payment', async (req, res) => {
    const m = await member(req.params.id);
    const { planId, billing, plan } = await checkPlan(store, req.body?.planId, req.body?.billing);
    const current = m.subscription;
    const renew =
      current && current.planId === planId && current.billing === billing && !isExpired(current);
    const from = renew ? new Date(current.nextBilling) : new Date();
    const nextBilling = addDays(from, billing === 'yearly' ? 365 : 30).toISOString();
    await store.setSubscription(m.id, { planId, billing, nextBilling });
    const plans = await store.listPlans();
    const paid = amountDue(plans, planId, billing);
    await store.notify([m.id], {
      kind: 'subscription',
      title: `Your ${plan.name} plan is active`,
      body: `Payment of ${paid} DT received at the desk. Your ${billing} ${plan.name} plan runs until ${formatDay(toIso(new Date(nextBilling)))}.`,
      link: '/subscription',
    });
    res.json({ member: await withPrices(await member(m.id)), paid });
  });

  // DELETE /api/reception/members/:id/pending : refuse / annule la demande en attente
  r.delete('/members/:id/pending', async (req, res) => {
    const m = await member(req.params.id);
    await store.clearPendingPlan(m.id);
    res.json(await withPrices(await member(m.id)));
  });

  // DELETE /api/reception/members/:id : supprime le compte d'un adhérent (à sa demande)
  r.delete('/members/:id', async (req, res) => {
    const m = await member(req.params.id);
    await deleteMemberAccount(store, mailer, m.id, { byReception: true });
    res.status(204).end();
  });

  // ----- Commandes de compléments
  // GET /api/reception/orders
  r.get('/orders', async (_req, res) => {
    res.json(await store.listAllOrders());
  });

  // POST /api/reception/orders/:id/collect : payée et retirée
  r.post('/orders/:id/collect', async (req, res) => {
    const id = Number(req.params.id);
    const owner = Number.isInteger(id) ? await store.getOrderOwner(id) : null;
    if (!owner) throw new HttpError(404, 'Order not found.');
    if (owner.collected_at) throw new HttpError(409, 'This order was already collected.');
    await store.markOrderCollected(id);
    res.json((await store.listAllOrders()).find((o) => o.id === id));
  });

  // ----- Messages des adhérents
  // GET /api/reception/messages
  r.get('/messages', async (_req, res) => {
    res.json(await store.listAllMessages());
  });

  // POST /api/reception/messages/:id/reply  { reply }
  r.post('/messages/:id/reply', async (req, res) => {
    const reply = String(req.body?.reply ?? '').trim();
    if (reply.length < 2 || reply.length > 2000)
      throw new HttpError(400, 'The reply must be 2 to 2000 characters long.');
    const m = await store.replyMessage(Number(req.params.id), reply);
    if (!m) throw new HttpError(404, 'Message not found.');
    await store.notify([m.userId], {
      kind: 'message',
      title: 'The reception replied to your message',
      body: `“${m.subject}”: ${reply.length > 120 ? reply.slice(0, 117) + '…' : reply}`,
      link: '/contact',
    });
    const { userId: _userId, ...message } = m;
    res.json(message);
  });

  // ----- Calendrier : jours fériés et fermetures
  // POST /api/reception/calendar  { from, to?, kind: 'holiday'|'closure', name, closed, openHour?, closeHour?, note? }
  // Enregistre une ou plusieurs journées, annule les séances hors horaires et prévient les adhérents
  r.post('/calendar', async (req, res) => {
    const b = req.body ?? {};
    const from = b.from;
    const to = b.to || b.from;
    if (!isIsoDate(from) || !isIsoDate(to) || to < from) throw new HttpError(400, 'Invalid dates.');
    if (from < toIso(new Date())) throw new HttpError(400, 'Choose a date from today onwards.');
    const kind = b.kind === 'holiday' ? 'holiday' : 'closure';
    const name = String(b.name ?? '').trim();
    const note = String(b.note ?? '').trim();
    if (name.length < 2 || name.length > 80)
      throw new HttpError(400, 'Give a short reason (2 to 80 characters).');
    if (note.length > 300) throw new HttpError(400, 'The note is too long (max 300 characters).');
    let openHour = null;
    let closeHour = null;
    if (!b.closed) {
      openHour = Number(b.openHour);
      closeHour = Number(b.closeHour);
      if (
        !Number.isInteger(openHour) ||
        !Number.isInteger(closeHour) ||
        openHour < 5 ||
        closeHour > 24 ||
        closeHour - openHour < 1
      )
        throw new HttpError(400, 'Invalid opening hours.');
    }
    const dates = [];
    for (let d = fromIso(from); toIso(d) <= to; d = addDays(d, 1)) dates.push(toIso(d));
    if (dates.length > MAX_CLOSURE_DAYS)
      throw new HttpError(400, `A closure can last ${MAX_CLOSURE_DAYS} days at most.`);
    for (const date of dates)
      await store.upsertGymDay({ date, kind, name, openHour, closeHour, note });
    const { cancelled, emailed } = await announceDays(store, dates, { mailer });
    res.status(201).json({ days: await store.listGymDays(from, to), cancelled, emailed });
  });

  // DELETE /api/reception/calendar/:date : la journée retrouve ses horaires habituels
  r.delete('/calendar/:date', async (req, res) => {
    const { date } = req.params;
    if (!isIsoDate(date)) throw new HttpError(400, 'Invalid date.');
    if (!(await store.deleteGymDay(date)))
      throw new HttpError(404, 'No special hours on this day.');
    if (date >= toIso(new Date())) await announceDays(store, [date], { mailer });
    res.status(204).end();
  });

  // ----- Annonces aux adhérents (événement, nouveauté, information importante)
  // POST /api/reception/announcements  { subject, message } → { notified, emailed }
  // Notification in-app + e-mail à chaque adhérent
  r.post('/announcements', async (req, res) => {
    const subject = String(req.body?.subject ?? '').trim();
    const message = String(req.body?.message ?? '').trim();
    if (subject.length < 3 || subject.length > 120)
      throw new HttpError(400, 'The subject must be 3 to 120 characters long.');
    if (message.length < 10 || message.length > 2000)
      throw new HttpError(400, 'The message must be 10 to 2000 characters long.');
    const ids = await store.listUserIds(['member']);
    const ref = `announcement:${Date.now()}`;
    await store.notify(ids, {
      ref,
      kind: 'announcement',
      title: subject,
      body: message.length > 240 ? message.slice(0, 237) + '…' : message,
      link: '/dashboard',
    });
    const emailed = await emailMembers(store, mailer, {
      force: true,
      refs: [ref],
      subject,
      title: subject,
      paragraphs: message
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean),
      path: '/dashboard',
    });
    res.status(201).json({ notified: ids.length, emailed });
  });

  return r;
}

async function checkPlan(store, planId, billing) {
  const plan = (await store.listPlans()).find((p) => p.id === planId);
  if (!plan) throw new HttpError(400, 'Unknown plan.');
  if (billing !== 'monthly' && billing !== 'yearly')
    throw new HttpError(400, 'Billing must be "monthly" or "yearly".');
  return { planId, billing, plan };
}
