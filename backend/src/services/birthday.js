import { randomBytes } from 'node:crypto';
import { config } from '../config.js';
import { isExpired } from '../utils/pricing.js';
import { birthdayEmail } from './mailer.js';

/** Le cadeau d'anniversaire se retire à l'accueil dans les 48 h qui suivent le début du jour J */
const BIRTHDAY_HOURS = 48;

/** Date d'anniversaire d'une année donnée (29 février → 28 février les années non bissextiles) */
function birthdayIn(year, month, day) {
  const d = new Date(year, month - 1, day);
  return d.getMonth() === month - 1 ? d : new Date(year, month - 1, day - 1);
}

/**
 * Fenêtre du cadeau : du jour de l'anniversaire à 00:00 jusqu'à 48 h plus tard.
 * @returns {{ year: number, start: Date, end: Date } | null} null hors fenêtre ou sans date de naissance
 */
function birthdayWindow(birthDate, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate ?? '');
  if (!m) return null;
  const [month, day] = [Number(m[2]), Number(m[3])];
  // anniversaire de cette année, ou de l'an dernier (31 décembre → fenêtre jusqu'au 2 janvier)
  for (const year of [now.getFullYear(), now.getFullYear() - 1]) {
    const start = birthdayIn(year, month, day);
    const end = new Date(start.getTime() + BIRTHDAY_HOURS * 3600_000);
    if (now >= start && now < end) return { year, start, end };
  }
  return null;
}

/** Abonnement en cours de validité */
async function hasActiveMembership(store, userId) {
  const sub = await store.getSubscription(userId);
  return !!sub && !isExpired(sub);
}

/**
 * État du cadeau d'anniversaire d'un adhérent :
 * { birthday, activeMembership, eligible, availableUntil, reward }
 */
export async function birthdayStatus(store, userId, now = new Date()) {
  const profile = await store.getProfile(userId);
  const win = birthdayWindow(profile?.birthDate, now);
  if (!win)
    return {
      birthday: false,
      activeMembership: false,
      eligible: false,
      availableUntil: null,
      reward: null,
    };
  const activeMembership = await hasActiveMembership(store, userId);
  const reward = await store.getBirthdayReward(userId, win.year);
  return {
    birthday: true,
    activeMembership,
    eligible: activeMembership && !reward,
    availableUntil: win.end.toISOString(),
    reward,
  };
}

/** Code à présenter à l'accueil : BDAY-XXXXX (sans caractères ambigus) */
function rewardCode() {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(5);
  return `BDAY-${[...bytes].map((b) => alphabet[b % alphabet.length]).join('')}`;
}

/** Réclame le cadeau : renvoie { reward } ou { error: { status, message } } */
export async function claimBirthdayReward(store, userId, now = new Date()) {
  const profile = await store.getProfile(userId);
  const win = birthdayWindow(profile?.birthDate, now);
  if (!win)
    return {
      error: {
        status: 400,
        message: 'The birthday gift can only be claimed within 48 hours of your birthday.',
      },
    };
  if (!(await hasActiveMembership(store, userId)))
    return {
      error: {
        status: 403,
        message: 'An active membership is required to claim the birthday gift.',
      },
    };
  const existing = await store.getBirthdayReward(userId, win.year);
  if (existing) return { reward: existing, existing: true };
  const reward = await store.createBirthdayReward(userId, {
    year: win.year,
    code: rewardCode(),
    expiresAt: win.end.toISOString(),
  });
  await store.notify(await store.listUserIds(['receptionist']), {
    kind: 'birthday',
    title: 'Birthday gift claimed',
    body: `${profile.username} will come for a free protein bar (code ${reward.code}).`,
    link: '/reception',
  });
  return { reward };
}

/** Notification in-app le jour de l'anniversaire (une fois par an) */
export async function notifyBirthday(store, userId, now = new Date()) {
  const status = await birthdayStatus(store, userId, now);
  if (!status.birthday || !status.activeMembership) return;
  const profile = await store.getProfile(userId);
  await store.notify([userId], {
    ref: `birthday:${birthdayWindow(profile.birthDate, now).year}`,
    kind: 'birthday',
    title: `Happy birthday, ${profile.firstName || profile.username}! 🎂`,
    body: `A free protein bar is waiting for you at the reception. Claim it on your dashboard and pick it up within ${BIRTHDAY_HOURS} hours.`,
    link: '/dashboard',
  });
}

/**
 * E-mail d'anniversaire aux adhérents dont c'est l'anniversaire (abonnement actif), une fois par an.
 * Tâche planifiée : idempotente grâce à email_log.
 * @returns {Promise<number>} nombre d'e-mails envoyés
 */
export async function emailBirthdays(store, mailer, now = new Date()) {
  if (!mailer) return 0;
  let sent = 0;
  for (const m of await store.listMembers()) {
    const win = birthdayWindow(m.birthDate, now);
    if (!win || !m.subscription || isExpired(m.subscription)) continue;
    const ref = `birthday:${win.year}`;
    if ((await store.sentEmailRefs(m.id, [ref])).length) continue;
    try {
      await mailer.send({
        to: m.email,
        ...birthdayEmail(m.name.split(' ')[0], `${config.appUrl}/dashboard`, BIRTHDAY_HOURS),
      });
      await store.logEmails(m.id, [ref]);
      sent++;
    } catch (err) {
      console.error(`E-mail d'anniversaire non envoyé à ${m.email} : ${err.message}`);
    }
  }
  return sent;
}
