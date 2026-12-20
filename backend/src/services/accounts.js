import { toIso } from '../utils/dates.js';
import { hourLabel } from '../utils/hours.js';
import { formatDay } from './calendar.js';
import { noticeEmail } from './mailer.js';

/**
 * Supprime le compte d'un adhérent (par lui-même ou par l'accueil).
 * Les coachs des séances privées à venir sont prévenus, puis toutes les données liées
 * (séances, abonnement, commandes, messages, favoris, notifications) sont supprimées en cascade.
 * Un e-mail de confirmation est envoyé à l'adresse du compte (sans bloquer en cas d'échec).
 */
export async function deleteMemberAccount(store, mailer, userId, { byReception = false } = {}) {
  const profile = await store.getProfile(userId);
  if (!profile) return false;
  const today = toIso(new Date());
  const upcoming = (await store.listSessions(userId)).filter((s) => s.coachId && s.date >= today);
  for (const s of upcoming) {
    await store.notify(await store.listCoachUserIds(s.coachId), {
      kind: 'session',
      title: 'Session cancelled: account closed',
      body: `${profile.username}'s account was closed: the session of ${formatDay(s.date)} at ${hourLabel(s.hour)} is cancelled.`,
      link: '/coach/schedule',
    });
  }
  await store.deleteUser(userId);
  try {
    await mailer?.send({
      to: profile.email,
      ...noticeEmail(profile.firstName || profile.username, {
        subject: 'Your Gymora account has been deleted',
        title: 'Account deleted',
        paragraphs: [
          byReception
            ? 'Your Gymora account has been closed by our reception team, as requested.'
            : 'Your Gymora account has been deleted, as you requested.',
          'Your profile, bookings, orders and messages have been removed. You are welcome back anytime: just create a new account.',
        ],
      }),
    });
  } catch (err) {
    console.error(`E-mail de suppression de compte non envoyé : ${err.message}`);
  }
  return true;
}
