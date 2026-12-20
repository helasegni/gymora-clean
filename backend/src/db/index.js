import { config } from '../config.js';
import { createSqliteStore } from './sqlite-store.js';
import { seedDemoUsers } from './seed.js';
import { syncHolidays } from '../services/calendar.js';

/**
 * Ouvre la base SQLite (fichier créé au premier démarrage) et ajoute les comptes de démonstration
 * (adhérents, coachs, accueil) ainsi que les jours fériés.
 * @param {{ file?: string }} options  file = ":memory:" pour une base temporaire (tests)
 */
export async function openStore({ file = config.dbFile } = {}) {
  const store = createSqliteStore(file);
  await store.init();
  await seedDemoUsers(store);
  await syncHolidays(store);
  return store;
}
