/**
 * Donne à un membre de l'équipe le même accès SSH qu'au propriétaire (base, fichiers, mise en ligne),
 * avec sa propre clé, sans partager le mot de passe alwaysdata : `npm run share-access`
 * `npm run share-access -- --remove` retire toutes les clés ajoutées par cette commande.
 */
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';

const SERVER = 'gymora@ssh-gymora.alwaysdata.net';
const TAG = 'gymora-team';
const VIEW = 'cd gymora/backend && NODEJS_VERSION=24 node --no-warnings scripts/watch-db.js';
const FILE = '.ssh/authorized_keys';

const remove = process.argv.includes('--remove');
let line = '';
let filter = ` ${TAG}$`;
if (!remove) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question('Paste the PUBLIC key (starts with ssh-ed25519): ')).trim();
  rl.close();
  // Type et clé seulement : le commentaire libre est remplacé par notre étiquette
  const key = answer.match(/^ssh-ed25519 (AAAA[A-Za-z0-9+/]{64})(\s|$)/)?.[1];
  if (!key) {
    console.error('\nThis is not a complete ssh-ed25519 public key. Nothing changed.');
    process.exit(1);
  }
  line = `ssh-ed25519 ${key} ${TAG}\n`;
  filter = ` ${key} `; // la même clé n'est jamais ajoutée deux fois
}

const steps = [
  'umask 077',
  'mkdir -p .ssh',
  `touch ${FILE}`,
  `{ grep -v '${filter}' ${FILE}; cat; } > ${FILE}.new`,
  `mv ${FILE}.new ${FILE}`,
  `echo ${remove ? 'ACCESS-REMOVED' : 'ACCESS-ADDED'}`,
];
if (!remove) {
  steps.push(
    `{ (${VIEW.replace('node ', 'timeout 4 node ')}) < /dev/null | grep -q 'live database' && echo LIVE-VIEW-OK || echo LIVE-VIEW-FAILED; }`,
  );
}
const remote = steps.join(' && ');

if (process.argv.includes('--print')) {
  console.log(JSON.stringify({ remote, line }));
  process.exit(0);
}

console.log('\nConnecting to the server. Type the alwaysdata password:');
const ssh = spawnSync('ssh', [SERVER, remote], {
  input: line,
  stdio: ['pipe', 'inherit', 'inherit'],
});
if (ssh.status !== 0) {
  console.error('\nNot confirmed: run the command again.');
  process.exit(1);
}
