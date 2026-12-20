import { Router } from 'express';
import { notifyUpcomingHolidays } from '../services/calendar.js';
import { notifyBirthday } from '../services/birthday.js';
import { HttpError } from '../utils/validate.js';

/** /api/notifications : notifications in-app (fermetures, jours fériés, abonnement, séances, messages) */
export function notificationsRoutes(store) {
  const r = Router();

  // GET /api/notifications → { items, unread }
  r.get('/', async (req, res) => {
    if (req.user.role !== 'receptionist') await notifyUpcomingHolidays(store, req.user.id);
    if (req.user.role === 'member') await notifyBirthday(store, req.user.id);
    res.json({
      items: await store.listNotifications(req.user.id),
      unread: await store.countUnread(req.user.id),
    });
  });

  // POST /api/notifications/read : toutes marquées comme lues
  r.post('/read', async (req, res) => {
    await store.markNotificationsRead(req.user.id);
    res.status(204).end();
  });

  // POST /api/notifications/:id/read
  r.post('/:id/read', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new HttpError(400, 'Invalid notification.');
    await store.markNotificationsRead(req.user.id, id);
    res.status(204).end();
  });

  return r;
}
