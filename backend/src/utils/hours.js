import { HOLIDAY_HOURS, OPENING_HOURS } from '../data/catalog.js';
import { fromIso } from './dates.js';

/** Heure lisible : 9 → « 09:00 » */
export function hourLabel(h) {
  return `${String(h).padStart(2, '0')}:00`;
}

/** Horaires habituels d'une date YYYY-MM-DD (dimanche : horaires réduits) */
function regularHours(iso) {
  return fromIso(iso).getDay() === 0 ? OPENING_HOURS.sunday : OPENING_HOURS.weekday;
}

/**
 * Horaires effectifs d'une journée, compte tenu d'un éventuel jour particulier (férié ou fermeture).
 * @param {string} iso date YYYY-MM-DD
 * @param {{ kind, name, openHour, closeHour, note } | null} day ligne de gym_days
 * @returns {{ date, open, close, closed, kind, name, note }} open/close = null si la salle est fermée
 */
export function dayHours(iso, day = null) {
  if (!day)
    return { date: iso, ...regularHours(iso), closed: false, kind: 'regular', name: '', note: '' };
  const closed = day.openHour == null || day.closeHour == null;
  return {
    date: iso,
    open: closed ? null : day.openHour,
    close: closed ? null : day.closeHour,
    closed,
    kind: day.kind,
    name: day.name,
    note: day.note ?? '',
  };
}

/** Vrai si une séance d'une heure commençant à `hour` tient dans les horaires de la journée */
export function slotIsOpen(hours, hour) {
  return !hours.closed && hour >= hours.open && hour + 1 <= hours.close;
}

/** Horaires d'un jour férié ordinaire, ou fermeture (Aïds) */
export function holidayRow({ date, name, closed, note }) {
  return {
    date,
    kind: 'holiday',
    name,
    openHour: closed ? null : HOLIDAY_HOURS.open,
    closeHour: closed ? null : HOLIDAY_HOURS.close,
    note,
  };
}

/** Texte lisible des horaires d'une journée (notifications) */
export function describeHours(h) {
  return h.closed ? 'closed all day' : `open ${hourLabel(h.open)} – ${hourLabel(h.close)}`;
}
