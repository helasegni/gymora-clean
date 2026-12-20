import { Router } from 'express';
import { CLASS_CAPACITY, FIRST_HOUR, LAST_HOUR, SESSION_TYPES } from '../data/catalog.js';
import { fromIso, isIsoDate } from '../utils/dates.js';
import { HttpError } from '../utils/validate.js';
import { hourLabel, slotIsOpen } from '../utils/hours.js';
import { formatDay, hoursOn } from '../services/calendar.js';

/** /api/sessions : réservation de séances (My Plan) */
export function sessionsRoutes(store) {
  const r = Router();

  // GET /api/sessions
  r.get('/', async (req, res) => {
    res.json(await store.listSessions(req.user.id));
  });

  // GET /api/sessions/coach-busy?coach=c3&from=YYYY-MM-DD&to=YYYY-MM-DD
  // Créneaux où ce coach est déjà réservé (sans aucune information sur les autres adhérents)
  r.get('/coach-busy', async (req, res) => {
    const { coach, from, to } = req.query;
    if (!isIsoDate(from) || !isIsoDate(to)) throw new HttpError(400, 'Invalid date range.');
    if (!(await store.listCoaches()).some((c) => c.id === coach))
      throw new HttpError(404, 'Unknown coach.');
    res.json(await store.listCoachBusy(coach, from, to));
  });

  // GET /api/sessions/classes?from=YYYY-MM-DD&to=YYYY-MM-DD
  // Places occupées dans les cours collectifs → { capacity: { crossfit, abs }, slots: [{ date, hour, type, count }] }
  r.get('/classes', async (req, res) => {
    const { from, to } = req.query;
    if (!isIsoDate(from) || !isIsoDate(to)) throw new HttpError(400, 'Invalid date range.');
    res.json({ capacity: CLASS_CAPACITY, slots: await store.listClassOccupancy(from, to) });
  });

  // POST /api/sessions  { type, date: "YYYY-MM-DD", hour, coachId? }
  r.post('/', async (req, res) => {
    const { type, date } = req.body ?? {};
    const hour = Number(req.body?.hour);
    if (!SESSION_TYPES.includes(type)) throw new HttpError(400, 'Unknown session type.');
    if (!isIsoDate(date)) throw new HttpError(400, 'Invalid date.');
    if (!Number.isInteger(hour) || hour < FIRST_HOUR || hour > LAST_HOUR) {
      throw new HttpError(400, `Sessions can be booked from ${FIRST_HOUR}:00 to ${LAST_HOUR}:00.`);
    }
    const start = fromIso(date);
    start.setHours(hour);
    if (start < new Date()) throw new HttpError(400, 'This slot is in the past.');
    // horaires de la salle (dimanche, jours fériés, fermetures exceptionnelles)
    const hours = await hoursOn(store, date);
    if (hours.closed)
      throw new HttpError(
        400,
        `The gym is closed on ${formatDay(date)}${hours.name ? ` (${hours.name})` : ''}.`,
      );
    if (!slotIsOpen(hours, hour))
      throw new HttpError(
        400,
        `On ${formatDay(date)} the gym is open from ${hourLabel(hours.open)} to ${hourLabel(hours.close)}: sessions start between ${hourLabel(hours.open)} and ${hourLabel(hours.close - 1)}.`,
      );

    const taken = (await store.listSessions(req.user.id)).some(
      (s) => s.date === date && s.hour === hour,
    );
    if (taken) throw new HttpError(409, 'This slot is already booked.');

    // Séance privée : coach choisi, sinon le coach préféré de l'adhérent
    let coachId = null;
    if (type === 'private-coach') {
      coachId = req.body?.coachId ?? (await store.getProfile(req.user.id)).preferredCoachId;
      if (!coachId) throw new HttpError(400, 'Choose a coach for your private session.');
      const coach = (await store.listCoaches()).find((c) => c.id === coachId);
      if (!coach) throw new HttpError(400, 'Unknown coach.');
      const busy = await store.listCoachBusy(coachId, date, date);
      if (busy.some((b) => b.hour === hour))
        throw new HttpError(409, `Coach ${coach.name} is not available at that time.`);
    }

    const capacity = CLASS_CAPACITY[type] ?? null;
    const session = await store.createSession(
      req.user.id,
      { type, date, hour, coachId },
      { capacity },
    );
    if (!session) {
      const label = type === 'crossfit' ? 'CrossFit' : 'Abs';
      throw new HttpError(
        409,
        `This ${label} class is full (${capacity} participants max). Please pick another time.`,
      );
    }
    if (coachId) {
      const member = await store.getProfile(req.user.id);
      await store.notify(await store.listCoachUserIds(coachId), {
        kind: 'session',
        title: 'New private session',
        body: `${member.username} booked a session with you on ${formatDay(date)} at ${hourLabel(hour)}.`,
        link: '/coach/schedule',
      });
    }
    res.status(201).json(session);
  });

  // DELETE /api/sessions/:id
  r.delete('/:id', async (req, res) => {
    const session = await store.getSession(req.params.id);
    const ok = await store.deleteSession(req.user.id, req.params.id);
    if (!ok) throw new HttpError(404, 'Session not found.');
    if (session.coachId) {
      const member = await store.getProfile(req.user.id);
      await store.notify(await store.listCoachUserIds(session.coachId), {
        kind: 'session',
        title: 'Session cancelled by a member',
        body: `${member.username} cancelled the session of ${formatDay(session.date)} at ${hourLabel(session.hour)}.`,
        link: '/coach/schedule',
      });
    }
    res.status(204).end();
  });

  return r;
}
