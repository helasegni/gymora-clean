import { emailUpcomingHolidays } from './calendar.js';
import { emailBirthdays } from './birthday.js';

/** Fréquence des tâches automatiques (rappels par e-mail) */
const EVERY_MS = 60 * 60_000;

/**
 * Tâches périodiques de l'API (une fois au démarrage, puis toutes les heures) :
 * e-mails de rappel des jours fériés à venir et e-mails d'anniversaire.
 * Chaque tâche est idempotente (table email_log).
 * @returns {() => void} arrête le planificateur
 */
export function startScheduler(store, mailer, tasks = [emailUpcomingHolidays, emailBirthdays]) {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      for (const task of tasks) await task(store, mailer);
    } catch (err) {
      console.error(`Tâche planifiée en échec : ${err.message}`);
    } finally {
      running = false;
    }
  };
  tick();
  const timer = setInterval(tick, EVERY_MS);
  timer.unref();
  return () => clearInterval(timer);
}
