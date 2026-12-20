import { Router } from 'express';
import { FIRST_HOUR, LAST_HOUR } from '../data/catalog.js';
import { fromIso, isIsoDate, toIso } from '../utils/dates.js';
import { hourLabel, slotIsOpen } from '../utils/hours.js';
import { formatDay, hoursOn } from '../services/calendar.js';
import { HttpError } from '../utils/validate.js';

const ATTENDANCE = ['attended', 'no-show'];

/** /api/coach : interface des coachs (planning, pointage, indisponibilités, adhérents, fiche) */
export function coachRoutes(store) {
  const r = Router();

  /** Fiche coach liée au compte connecté */
  async function myCoach(req) {
    const coach = req.user.coachId ? await store.getCoach(req.user.coachId) : null;
    if (!coach) throw new HttpError(403, 'This account is not linked to a coach profile.');
    return coach;
  }
  /** Séance privée de ce coach */
  async function mySession(req) {
    const coach = await myCoach(req);
    const s = await store.getSession(req.params.id);
    if (!s || s.coachId !== coach.id) throw new HttpError(404, 'Session not found.');
    return { coach, session: s };
  }
  const started = (s) => {
    const d = fromIso(s.date);
    d.setHours(s.hour);
    return d <= new Date();
  };

  // GET /api/coach/schedule?from=YYYY-MM-DD&to=YYYY-MM-DD → { coach, sessions, blocks }
  r.get('/schedule', async (req, res) => {
    const { from, to } = req.query;
    if (!isIsoDate(from) || !isIsoDate(to) || from > to)
      throw new HttpError(400, 'Invalid date range.');
    const coach = await myCoach(req);
    res.json({
      coach,
      sessions: await store.listCoachSessions(coach.id, from, to),
      blocks: await store.listBlocks(coach.id, from, to),
    });
  });

  // PATCH /api/coach/sessions/:id  { attendance: 'attended' | 'no-show' | null }
  r.patch('/sessions/:id', async (req, res) => {
    const { session } = await mySession(req);
    const value = req.body?.attendance ?? null;
    if (value !== null && !ATTENDANCE.includes(value))
      throw new HttpError(400, 'Attendance must be "attended" or "no-show".');
    if (!started(session))
      throw new HttpError(400, 'Attendance can be recorded once the session has started.');
    await store.setAttendance(session.id, value);
    res.json({ ...session, attendance: value });
  });

  // DELETE /api/coach/sessions/:id  { reason? } : la séance est annulée et l'adhérent prévenu
  r.delete('/sessions/:id', async (req, res) => {
    const { coach, session } = await mySession(req);
    if (started(session)) throw new HttpError(400, 'A past session cannot be cancelled.');
    const reason = String(req.body?.reason ?? '')
      .trim()
      .slice(0, 300);
    await store.deleteSessions([session.id]);
    await store.notify([session.userId], {
      kind: 'session',
      title: 'Private session cancelled',
      body: `Coach ${coach.name} cancelled your session of ${formatDay(session.date)} at ${hourLabel(session.hour)}.${reason ? ` Reason: ${reason}` : ''} Feel free to book another slot.`,
      link: '/my-plan',
    });
    res.status(204).end();
  });

  // POST /api/coach/blocks  { date, hours: [h, …] } : créneaux indisponibles
  r.post('/blocks', async (req, res) => {
    const coach = await myCoach(req);
    const { date } = req.body ?? {};
    const hours = Array.isArray(req.body?.hours)
      ? req.body.hours.map(Number)
      : [Number(req.body?.hour)];
    if (!isIsoDate(date)) throw new HttpError(400, 'Invalid date.');
    if (date < toIso(new Date())) throw new HttpError(400, 'This day is in the past.');
    if (!hours.length || hours.some((h) => !Number.isInteger(h) || h < FIRST_HOUR || h > LAST_HOUR))
      throw new HttpError(400, 'Invalid time slot.');
    const open = await hoursOn(store, date);
    const booked = new Set(
      (await store.listCoachSessions(coach.id, date, date)).map((s) => s.hour),
    );
    const created = [];
    for (const h of hours) {
      if (!slotIsOpen(open, h) || booked.has(h)) continue; // salle fermée ou séance déjà réservée
      created.push(await store.addBlock(coach.id, date, h));
    }
    if (!created.length && hours.length === 1)
      throw new HttpError(
        409,
        booked.has(hours[0])
          ? 'A member booked this slot: cancel the session first.'
          : 'The gym is closed at that time.',
      );
    res.status(201).json(created);
  });

  // DELETE /api/coach/blocks/:id
  r.delete('/blocks/:id', async (req, res) => {
    const coach = await myCoach(req);
    if (!(await store.deleteBlock(coach.id, req.params.id)))
      throw new HttpError(404, 'Slot not found.');
    res.status(204).end();
  });

  // GET /api/coach/members : adhérents suivis (séances avec ce coach ou coach préféré)
  r.get('/members', async (req, res) => {
    const coach = await myCoach(req);
    const sessions = await store.listCoachSessions(coach.id, '0000-01-01', '9999-12-31');
    const now = new Date();
    const members = (await store.listMembers()).filter(
      (m) => m.preferredCoachId === coach.id || sessions.some((s) => s.member.id === m.id),
    );
    res.json(
      members.map((m) => {
        const mine = sessions.filter((s) => s.member.id === m.id);
        const at = (s) => {
          const d = fromIso(s.date);
          d.setHours(s.hour);
          return d;
        };
        const past = mine.filter((s) => at(s) <= now);
        const next = mine.find((s) => at(s) > now) ?? null;
        return {
          id: m.id,
          name: m.name,
          avatarUrl: m.avatarUrl,
          email: m.email,
          phone: m.phone,
          gender: m.gender,
          weightKg: m.weightKg,
          heightCm: m.heightCm,
          bodyFatPct: m.bodyFatPct,
          muscleMassPct: m.muscleMassPct,
          planId: m.subscription?.planId ?? null,
          preferred: m.preferredCoachId === coach.id,
          sessions: mine.length,
          attended: past.filter((s) => s.attendance === 'attended').length,
          noShows: past.filter((s) => s.attendance === 'no-show').length,
          lastSession: past.at(-1) ? { date: past.at(-1).date, hour: past.at(-1).hour } : null,
          nextSession: next ? { date: next.date, hour: next.hour } : null,
        };
      }),
    );
  });

  // GET /api/coach/profile ; PUT /api/coach/profile  { specialty, bio, photo }
  r.get('/profile', async (req, res) => {
    res.json(await myCoach(req));
  });
  r.put('/profile', async (req, res) => {
    const coach = await myCoach(req);
    const specialty = String(req.body?.specialty ?? coach.specialty).trim();
    const bio = String(req.body?.bio ?? coach.bio).trim();
    const photo = String(req.body?.photo ?? coach.photo);
    if (specialty.length < 2 || specialty.length > 60)
      throw new HttpError(400, 'The specialty must be 2 to 60 characters long.');
    if (bio.length > 400) throw new HttpError(400, 'The bio is too long (max 400 characters).');
    if (!/^(data:image\/(png|jpe?g|webp);base64,|images\/)/.test(photo))
      throw new HttpError(400, 'Invalid photo.');
    if (photo.length > 1_500_000) throw new HttpError(413, 'Photo is too large (max ~1 MB).');
    res.json(await store.updateCoach(coach.id, { specialty, bio, photo }));
  });

  return r;
}
