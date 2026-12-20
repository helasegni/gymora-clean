/**
 * Vue en direct de la base, pour `npm run watch-db` et `npm run edit-db`.
 * Seul le site ouvre la base : chez l'hébergeur, les commandes SSH s'exécutent sur une autre machine,
 * et SQLite (mode WAL) ne permet pas à deux machines d'ouvrir le même fichier.
 * Les commandes échangent donc de petits fichiers avec le site, dans data/live/.
 */
import { closeSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const ACTIVE_MS = 700;
const IDLE_MS = 2000;
/** Sans nouvelle de la commande pendant ce délai, la base n'est plus lue */
const VIEWER_TIMEOUT_MS = 15_000;
const MAX_CHANGES = 200;
const MAX_ROWS = 100;

/** Tables suivies : clé d'une ligne, et colonnes affichées quand elle est créée */
const TABLES = {
  users: { key: ['id'], show: ['username', 'email', 'gender', 'role', 'password_hash'] },
  subscriptions: { key: ['user_id'], show: ['plan_id', 'billing', 'pending_plan_id'] },
  sessions: { key: ['id'], show: ['user_id', 'type', 'date', 'hour', 'coach_id'] },
  favorites: { key: ['user_id', 'exercise_id'], show: [] },
  orders: { key: ['id'], show: ['user_id', 'total'] },
  messages: { key: ['id'], show: ['user_id', 'topic', 'subject', 'status'] },
  notifications: { key: ['id'], show: ['user_id', 'title'] },
  two_factor_codes: { key: ['challenge_hash'], show: ['user_id', 'purpose', 'code_hash'] },
  birthday_rewards: { key: ['user_id', 'year'], show: ['code'] },
};
/** Colonnes personnelles : leur changement est signalé, jamais leur contenu */
const HIDDEN = new Set(['avatar_url', 'phone', 'last_name', 'birth_date']);

/** Fichiers échangés, créés à l'avance et réécrits sur place (jamais renommés) */
export function liveFiles(dbFile) {
  const folder = join(dirname(dbFile), 'live');
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const files = Object.fromEntries(
    ['viewer', 'view', 'request', 'result'].map((name) => [name, join(folder, `${name}.json`)]),
  );
  for (const file of Object.values(files)) closeSync(openSync(file, 'a', 0o600));
  return files;
}

/** Contenu d'un fichier échangé, ou null s'il est vide ou en cours d'écriture */
export function readLive(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}
export const writeLive = (file, value) => writeFileSync(file, JSON.stringify(value));

function display(column, value) {
  if (value === null) return 'NULL';
  if (HIDDEN.has(column)) return '(hidden)';
  const text = String(value);
  if (column === 'email') return text.replace(/^(.{2}).*(@.*)$/, '$1***$2');
  if (column.endsWith('_hash')) return `${text.slice(0, 16)}...`;
  return text.length > 40 ? `${text.slice(0, 40)}...` : text;
}
const cells = (row, columns) => columns.map((c) => `${c}=${display(c, row[c])}`).join('  ');

/** État de toutes les tables suivies : table → (clé → ligne) */
function snapshot(db) {
  return Object.fromEntries(
    Object.entries(TABLES).map(([name, { key }]) => {
      const rows = db.prepare(`SELECT * FROM ${name}`).all();
      return [name, new Map(rows.map((row) => [key.map((k) => row[k]).join('|'), row]))];
    }),
  );
}

/** Différences entre deux états : [signe, texte] */
function compare(before, after) {
  const lines = [];
  for (const [name, { key, show }] of Object.entries(TABLES)) {
    const label = name.padEnd(17);
    for (const [id, row] of after[name]) {
      const old = before[name].get(id);
      if (!old) {
        lines.push(['+', `${label}${cells(row, [...key, ...show])}`]);
        continue;
      }
      const edited = Object.keys(row).filter((c) => row[c] !== old[c]);
      if (edited.length) {
        const detail = edited.map((c) => `${c}: ${display(c, old[c])} -> ${display(c, row[c])}`);
        lines.push(['~', `${label}${cells(row, key)}  ${detail.join('  ')}`]);
      }
    }
    for (const [id, row] of before[name])
      if (!after[name].has(id)) lines.push(['-', `${label}${cells(row, key)}  deleted`]);
  }
  return lines;
}

/** Exécute une instruction de `edit-db`, après une copie de la base si elle la modifie */
function runSql(db, dbFile, { sql, backup }) {
  const [word] = sql.trim().toUpperCase().split(/\s/);
  if (!['SELECT', 'INSERT', 'UPDATE', 'DELETE'].includes(word))
    throw new Error('Only SELECT, INSERT, UPDATE and DELETE are accepted.');
  if (sql.replace(/;\s*$/, '').includes(';')) throw new Error('One instruction at a time.');
  if (word === 'SELECT') return { rows: db.prepare(sql).all().slice(0, MAX_ROWS) };
  if (word !== 'INSERT' && !/\bWHERE\b/i.test(sql))
    throw new Error('Add a WHERE, otherwise every row would change.');
  const statement = db.prepare(sql); // une faute de frappe ne crée pas de copie inutile
  let copy;
  if (backup) {
    const folder = join(dirname(dbFile), 'backups');
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    copy = join(folder, `before-edit-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
    db.prepare('VACUUM INTO ?').run(copy);
  }
  return { changed: Number(statement.run().changes), copy };
}

/** Démarre la réponse aux commandes ; renvoie une fonction d'arrêt */
export function startLiveDb(dbFile) {
  const files = liveFiles(dbFile);
  // Une demande restée d'un arrêt précédent n'est jamais rejouée
  let lastRequest = readLive(files.request)?.id;
  let beat = readLive(files.viewer)?.beat;
  let beatAt = -Infinity;
  let viewer = null;
  let db = null;
  let timer;

  const open = () => {
    if (db) return db;
    db = new DatabaseSync(dbFile);
    db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 2000');
    return db;
  };

  function answerRequest() {
    const request = readLive(files.request);
    if (!request?.id || request.id === lastRequest) return;
    lastRequest = request.id;
    let answer;
    try {
      answer = runSql(open(), dbFile, request);
    } catch (err) {
      answer = { error: err.message };
    }
    writeLive(files.result, { id: request.id, ...answer });
  }

  function updateView() {
    const seen = readLive(files.viewer);
    if (seen?.beat && seen.beat !== beat) {
      beat = seen.beat;
      beatAt = performance.now();
      if (viewer?.id !== seen.id) {
        const check = open().prepare('PRAGMA quick_check').get().quick_check;
        viewer = { id: seen.id, check, state: null, start: null, changes: [] };
      }
    }
    if (!viewer) return false;
    if (performance.now() - beatAt > VIEWER_TIMEOUT_MS) {
      viewer = null;
      return false;
    }
    const next = snapshot(open());
    const first = !viewer.state;
    const lines = first ? [] : compare(viewer.state, next);
    viewer.state = next;
    if (first || lines.length) {
      const time = new Date().toLocaleTimeString('fr-FR');
      viewer.changes.push(...lines.map(([sign, text]) => ({ time, sign, text })));
      viewer.changes = viewer.changes.slice(-MAX_CHANGES);
      const counts = Object.entries(next).map(([name, rows]) => [name, rows.size]);
      viewer.start ??= Object.fromEntries(counts);
      writeLive(files.view, {
        id: viewer.id,
        check: viewer.check,
        counts: counts.map(([name, rows]) => [name, rows, rows - viewer.start[name]]),
        changes: viewer.changes,
      });
    }
    return true;
  }

  function tick() {
    let active = false;
    try {
      answerRequest();
      active = updateView();
    } catch (err) {
      console.error(`Live database view: ${err.message}`); // le site continue de fonctionner
    }
    timer = setTimeout(tick, active ? ACTIVE_MS : IDLE_MS);
    timer.unref();
  }
  tick();

  return () => {
    clearTimeout(timer);
    db?.close();
  };
}
