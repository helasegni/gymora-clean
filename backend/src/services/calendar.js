import { HOLIDAYS } from '../data/catalog.js';
import { addDays, fromIso, toIso } from '../utils/dates.js';
import { dayHours, describeHours, holidayRow, slotIsOpen } from '../utils/hours.js';
import { emailMembers } from './announcements.js';

/** Version de la liste des jours fériés : une nouvelle version ajoute les jours manquants au démarrage */
const HOLIDAYS_VERSION = '2026-2027.v1';
/** Les adhérents sont prévenus d'un jour férié dans les N jours qui viennent */
const HOLIDAY_NOTICE_DAYS = 10;
/** Les adhérents reçoivent un e-mail N jours avant un jour férié (horaires réduits ou fermeture) */
const HOLIDAY_EMAIL_DAYS = 7;

/** « Tue 9 Mar 2027 » */
export function formatDay(iso) {
  return fromIso(iso).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Horaires effectifs d'une date (jour particulier compris) */
export async function hoursOn(store, iso) {
  return dayHours(iso, await store.getGymDay(iso));
}

/**
 * Ajoute les jours fériés du catalogue, une seule fois par version :
 * les modifications de l'accueil (date d'un Aïd déplacée, jour supprimé) sont ensuite conservées.
 */
export async function syncHolidays(store) {
  if ((await store.getMeta('holidays')) === HOLIDAYS_VERSION) return;
  for (const h of HOLIDAYS) {
    if (await store.insertGymDayIfMissing(holidayRow(h))) await enforceDay(store, h.date);
  }
  await store.setMeta('holidays', HOLIDAYS_VERSION);
}

/**
 * Applique les horaires d'une journée : les séances qui tombent en dehors sont annulées.
 * @returns {Map<number, number>} nombre de séances annulées par adhérent
 */
async function enforceDay(store, iso) {
  const hours = await hoursOn(store, iso);
  const outside = (await store.listSessionsOn(iso)).filter((s) => !slotIsOpen(hours, s.hour));
  await store.deleteSessions(outside.map((s) => s.id));
  const byUser = new Map();
  for (const s of outside) byUser.set(s.userId, (byUser.get(s.userId) ?? 0) + 1);
  return byUser;
}

/** Clé anti-doublon d'une annonce : une notification par état de la journée */
function dayRef(h) {
  return `day:${h.date}:${h.kind === 'regular' ? 'regular' : h.closed ? 'closed' : `${h.open}-${h.close}`}`;
}

/** Titre et texte d'une annonce pour une journée */
function dayMessage(h) {
  const when = formatDay(h.date);
  if (h.kind === 'regular')
    return {
      title: `Regular hours on ${when}`,
      body: `The gym is back to its usual schedule (${describeHours(h)}).`,
    };
  const what = h.name ? `${h.name}: ` : '';
  return {
    title: h.closed ? `Gym closed on ${when}` : `Special hours on ${when}`,
    body: `${what}the gym is ${describeHours(h)}.${h.note ? ` ${h.note}` : ''}`,
  };
}

const cancelledText = (n) =>
  ` ${n} of your sessions booked that day ${n > 1 ? 'were' : 'was'} cancelled automatically.`;

/** Adhérents et coachs : destinataires des annonces de la salle */
async function audience(store) {
  return store.listUserIds(['member', 'coach']);
}

/** Clé anti-doublon des e-mails : une par journée et par état (partagée avec le rappel automatique) */
const emailRef = (h) => `email:${dayRef(h)}`;

/**
 * Annonce une ou plusieurs journées modifiées par l'accueil (fermeture, jour férié, retour aux horaires habituels).
 * Les séances hors horaires sont annulées et chaque adhérent concerné le lit dans sa notification.
 * Avec un mailer, l'annonce est aussi envoyée par e-mail à tous les adhérents.
 */
export async function announceDays(store, dates, { mailer = null } = {}) {
  const sorted = [...new Set(dates)].sort();
  if (!sorted.length) return { cancelled: 0 };
  const cancelled = new Map();
  for (const d of sorted)
    for (const [userId, n] of await enforceDay(store, d))
      cancelled.set(userId, (cancelled.get(userId) ?? 0) + n);

  const first = await hoursOn(store, sorted[0]);
  let ref, title, body;
  if (sorted.length === 1) {
    ({ title, body } = dayMessage(first));
    ref = dayRef(first);
  } else {
    const last = sorted.at(-1);
    const range = `${formatDay(sorted[0])} to ${formatDay(last)}`;
    const what = first.name ? ` (${first.name})` : '';
    title = first.closed
      ? `Gym closed from ${formatDay(sorted[0])}`
      : `Special hours from ${formatDay(sorted[0])}`;
    body = `The gym is ${describeHours(first)} from ${range}${what}.${first.note ? ` ${first.note}` : ''}`;
    ref = `range:${sorted[0]}:${last}:${dayRef(first)}:${Date.now()}`;
  }
  const link = '/my-plan';
  // d'abord les adhérents dont des séances ont été annulées (texte personnalisé), puis tous les autres
  for (const [userId, n] of cancelled)
    await store.notify([userId], {
      ref,
      kind: 'closure',
      title,
      body: body + cancelledText(n),
      link,
    });
  await store.notify(await audience(store), { ref, kind: 'closure', title, body, link });
  const emailed = await emailMembers(store, mailer, {
    force: true,
    refs: await Promise.all(sorted.map(async (d) => emailRef(await hoursOn(store, d)))),
    subject: title,
    title,
    paragraphs: [body],
    extra: (userId) => (cancelled.has(userId) ? cancelledText(cancelled.get(userId)).trim() : null),
    path: link,
    cta: 'Open my plan',
  });
  return { cancelled: [...cancelled.values()].reduce((a, b) => a + b, 0), emailed };
}

/**
 * Rappel automatique par e-mail des jours fériés à venir (dans les HOLIDAY_EMAIL_DAYS prochains jours).
 * Les jours consécutifs aux mêmes horaires (ex. les deux jours de l'Aïd) forment un seul e-mail.
 * Idempotent : chaque adhérent ne reçoit qu'un e-mail par journée (y compris s'il a déjà reçu l'annonce de l'accueil).
 * @returns {Promise<number>} nombre d'e-mails envoyés
 */
export async function emailUpcomingHolidays(store, mailer, now = new Date()) {
  const from = toIso(now);
  const until = toIso(addDays(now, HOLIDAY_EMAIL_DAYS));
  const days = (await store.listGymDays(from, toIso(addDays(now, HOLIDAY_EMAIL_DAYS + 14))))
    .filter((d) => d.kind === 'holiday')
    .map((d) => dayHours(d.date, d));
  const runs = [];
  for (const h of days) {
    const run = runs.at(-1);
    const prev = run?.at(-1);
    const same =
      prev &&
      toIso(addDays(fromIso(prev.date), 1)) === h.date &&
      prev.closed === h.closed &&
      prev.open === h.open &&
      prev.close === h.close;
    if (same) run.push(h);
    else runs.push([h]);
  }
  let sent = 0;
  for (const run of runs) {
    const first = run[0];
    if (first.date > until) break;
    const last = run.at(-1);
    const when =
      run.length === 1
        ? `on ${formatDay(first.date)}`
        : `from ${formatDay(first.date)} to ${formatDay(last.date)}`;
    const names = [...new Set(run.map((h) => h.name))].join(', ');
    const title = first.closed ? `Gym closed ${when}` : `Holiday hours ${when}`;
    sent += await emailMembers(store, mailer, {
      refs: run.map(emailRef),
      subject: title,
      title,
      paragraphs: [
        `${names}: the gym is ${describeHours(first)} ${when}.${first.note ? ` ${first.note}` : ''}`,
        first.closed
          ? 'Sessions cannot be booked on closed days. Plan your workouts around them!'
          : 'Sessions outside these hours cannot be booked. Plan your workouts accordingly.',
      ],
      path: '/my-plan',
      cta: 'Open my plan',
    });
  }
  return sent;
}

/**
 * Prévient un utilisateur des jours fériés à venir (dans les HOLIDAY_NOTICE_DAYS prochains jours).
 * Appelé à la lecture des notifications : idempotent grâce à la clé « day:… ».
 */
export async function notifyUpcomingHolidays(store, userId, now = new Date()) {
  const from = toIso(now);
  const to = toIso(addDays(now, HOLIDAY_NOTICE_DAYS));
  for (const day of await store.listGymDays(from, to)) {
    if (day.kind !== 'holiday') continue;
    const h = dayHours(day.date, day);
    await store.notify([userId], {
      ref: dayRef(h),
      kind: 'holiday',
      ...dayMessage(h),
      link: '/my-plan',
    });
  }
}
