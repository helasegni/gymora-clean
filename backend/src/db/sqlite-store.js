import { readFileSync } from 'node:fs';
import { createDatabase } from './database.js';
import { migrate } from './migrations.js';
import { syncCatalog } from './sync-catalog.js';
import { usersRepository } from './repositories/users.js';
import { authCodesRepository } from './repositories/auth-codes.js';
import { catalogRepository } from './repositories/catalog.js';
import { favoritesRepository } from './repositories/favorites.js';
import { sessionsRepository } from './repositories/sessions.js';
import { subscriptionsRepository } from './repositories/subscriptions.js';
import { ordersRepository } from './repositories/orders.js';
import { messagesRepository } from './repositories/messages.js';
import { calendarRepository } from './repositories/calendar.js';
import { birthdayRepository } from './repositories/birthday.js';
import { notificationsRepository } from './repositories/notifications.js';

const SCHEMA = readFileSync(new URL('../../db/schema.sql', import.meta.url), 'utf8');

/**
 * Stockage SQLite : réunit les repositories (un par domaine) derrière un seul objet `store`.
 * @param {string} file chemin du fichier de base, ou ":memory:" (tests)
 */
export function createSqliteStore(file) {
  const database = createDatabase(file);

  return {
    name: file === ':memory:' ? 'sqlite (memory)' : 'sqlite',

    /** Ouvre le fichier (créé si besoin), applique le schéma et synchronise le catalogue */
    async init() {
      database.open();
      database.exec(SCHEMA);
      migrate(database);
      syncCatalog(database);
    },
    async close() {
      database.close();
    },

    ...usersRepository(database),
    ...authCodesRepository(database),
    ...catalogRepository(database),
    ...favoritesRepository(database),
    ...sessionsRepository(database),
    ...subscriptionsRepository(database),
    ...ordersRepository(database),
    ...messagesRepository(database),
    ...calendarRepository(database),
    ...birthdayRepository(database),
    ...notificationsRepository(database),
  };
}
