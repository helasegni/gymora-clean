import { Router } from 'express';
import { HOLIDAY_HOURS, OPENING_HOURS } from '../data/catalog.js';

/** /api/calendar (public) : horaires d'ouverture, jours fériés et fermetures exceptionnelles */
export function calendarRoutes(store) {
  const r = Router();

  // GET /api/calendar → { openingHours, holidayHours, days: [{ date, kind, name, openHour, closeHour, note }] }
  // openHour / closeHour à null : salle fermée toute la journée
  r.get('/', async (_req, res) => {
    res.json({
      openingHours: OPENING_HOURS,
      holidayHours: HOLIDAY_HOURS,
      days: await store.listGymDays(),
    });
  });

  return r;
}
