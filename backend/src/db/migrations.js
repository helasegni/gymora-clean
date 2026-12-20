import { COACHES } from '../data/catalog.js';

/** Met à niveau une base créée avec une version précédente du schéma */
export function migrate({ all, get, run, tx, exec }) {
  const cols = all('PRAGMA table_info(exercises)').map((c) => c.name);
  if (!cols.includes('image_female')) exec('ALTER TABLE exercises ADD COLUMN image_female TEXT');
  // Objectif 04 : coach préféré, coach des séances privées, biographie des coachs
  const has = (table, col) => all(`PRAGMA table_info(${table})`).some((c) => c.name === col);
  if (!has('users', 'preferred_coach_id'))
    exec(
      'ALTER TABLE users ADD COLUMN preferred_coach_id TEXT REFERENCES coaches(id) ON DELETE SET NULL',
    );
  if (!has('sessions', 'coach_id'))
    exec('ALTER TABLE sessions ADD COLUMN coach_id TEXT REFERENCES coaches(id)');
  if (!has('coaches', 'bio')) exec("ALTER TABLE coaches ADD COLUMN bio TEXT NOT NULL DEFAULT ''");
  // Rôles (coach, accueil), pointage, formule en attente de paiement, retrait des commandes, réponses
  const add = (table, col, def) => {
    if (!has(table, col)) exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
  };
  add(
    'users',
    'role',
    "TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'coach', 'receptionist'))",
  );
  add('users', 'coach_id', 'TEXT REFERENCES coaches(id) ON DELETE SET NULL');
  add('coaches', 'edited', 'INTEGER NOT NULL DEFAULT 0');
  add('sessions', 'attendance', "TEXT CHECK (attendance IN ('attended', 'no-show'))");
  add('subscriptions', 'pending_plan_id', 'TEXT REFERENCES plans(id)');
  add('subscriptions', 'pending_billing', "TEXT CHECK (pending_billing IN ('monthly','yearly'))");
  add('subscriptions', 'pending_since', 'TEXT');
  add('orders', 'collected_at', 'TEXT');
  add('messages', 'reply', 'TEXT');
  add('messages', 'replied_at', 'TEXT');
  // Sujets « avis » et « problème à la salle » : la contrainte CHECK d'une ancienne table messages
  // ne les accepte pas, la table est donc recréée avec la nouvelle liste (données conservées)
  const msgSql = get(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'messages'",
  )?.sql;
  if (msgSql && !msgSql.includes("'facility'"))
    tx(() => {
      exec(
        msgSql
          .replace(/CREATE TABLE (IF NOT EXISTS )?"?messages"?/i, 'CREATE TABLE messages_new')
          .replace(/'technical'\s*\)/, "'technical','feedback','facility')"),
      );
      exec('INSERT INTO messages_new SELECT * FROM messages');
      exec('DROP TABLE messages');
      exec('ALTER TABLE messages_new RENAME TO messages');
    });
  exec('CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  // un coach ne peut pas avoir deux séances sur le même créneau (tous adhérents confondus)
  exec(`CREATE UNIQUE INDEX IF NOT EXISTS sessions_coach_slot
           ON sessions (coach_id, date, hour) WHERE coach_id IS NOT NULL`);
  // Une seule équipe de coachs pour tous les adhérents : les séances et préférences qui visaient
  // un coach retiré du catalogue (ou aucun coach) sont reportées sur un coach libre de l'équipe
  const ids = COACHES.map((c) => c.id);
  const known = JSON.stringify(ids);
  // ancienne équipe « masculine » → coach équivalent de l'équipe actuelle
  const REPLACED = { c5: 'c2', c6: 'c2', c7: 'c3', c8: 'c4' };
  for (const [from, to] of Object.entries(REPLACED))
    run('UPDATE users SET preferred_coach_id = ? WHERE preferred_coach_id = ?', to, from);
  run(
    'UPDATE users SET preferred_coach_id = NULL WHERE preferred_coach_id NOT IN (SELECT value FROM json_each(?))',
    known,
  );
  const orphans = all(
    `SELECT id, date, hour, coach_id FROM sessions WHERE type = 'private-coach'
       AND (coach_id IS NULL OR coach_id NOT IN (SELECT value FROM json_each(?)))`,
    known,
  );
  for (const s of orphans) {
    const free = [REPLACED[s.coach_id], ...ids].find(
      (id) =>
        id &&
        !get(
          'SELECT 1 FROM sessions WHERE coach_id = ? AND date = ? AND hour = ?',
          id,
          s.date,
          s.hour,
        ),
    );
    run('UPDATE sessions SET coach_id = ? WHERE id = ?', free ?? null, s.id);
  }
  run('DELETE FROM coaches WHERE id NOT IN (SELECT value FROM json_each(?))', known);
  if (has('coaches', 'team')) exec('ALTER TABLE coaches DROP COLUMN team');
}
