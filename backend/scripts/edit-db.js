/**
 * Modifie la base en SQL : `npm run edit-db` (« exit » pour quitter).
 * Une copie de la base est créée avant la première modification. UPDATE et DELETE sans WHERE sont refusés.
 * Le site doit être démarré : c'est lui qui exécute l'instruction (voir src/services/live-db.js).
 */
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { config } from '../src/config.js';
import { liveFiles, readLive, writeLive } from '../src/services/live-db.js';

const files = liveFiles(config.dbFile);
let copied = false;

async function run(sql) {
  const id = randomUUID();
  writeLive(files.request, { id, sql, backup: !copied });
  for (let i = 0; i < 60; i++) {
    await wait(250);
    const result = readLive(files.result);
    if (result?.id !== id) continue;
    if (result.error) return console.log(`Not done: ${result.error}`);
    if (result.rows) return console.table(result.rows);
    if (result.copy) {
      copied = true;
      console.log(`Copy saved first: ${result.copy}`);
    }
    return console.log(`${result.changed} row(s) changed.`);
  }
  writeLive(files.request, {}); // une demande sans réponse ne doit pas s'exécuter plus tard
  console.log(`No answer from the site. Open ${config.appUrl}, then check with a SELECT.`);
}

console.log(`GYMORA  database editor\n
Example:
  SELECT id, username FROM users;
  UPDATE users SET username = 'New name' WHERE id = 1;

Type exit to leave.\n`);
const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: 'sql> ' });
let open = true;
rl.on('close', () => (open = false));
rl.prompt();
for await (const line of rl) {
  const sql = line.trim();
  if (/^(exit|quit);?$/i.test(sql)) break;
  if (sql) await run(sql);
  if (open) rl.prompt();
}
rl.close();
