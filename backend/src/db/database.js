import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Connexion SQLite (module natif node:sqlite, aucune installation requise) et raccourcis de requêtes.
 * Les valeurs sont toujours passées en paramètres, jamais concaténées au SQL.
 * @param {string} file chemin du fichier de base, ou ":memory:" (tests)
 */
export function createDatabase(file) {
  let db;

  return {
    open() {
      if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
      db = new DatabaseSync(file);
      db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
    },
    close() {
      db?.close();
    },

    exec: (sql) => db.exec(sql),
    prepare: (sql) => db.prepare(sql),
    all: (sql, ...params) => db.prepare(sql).all(...params),
    get: (sql, ...params) => db.prepare(sql).get(...params),
    run: (sql, ...params) => db.prepare(sql).run(...params),

    /** Exécute plusieurs requêtes dans une transaction */
    tx(work) {
      db.exec('BEGIN');
      try {
        const result = work();
        db.exec('COMMIT');
        return result;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
  };
}
