/**
 * Met le site hébergé à jour : `npm run deploy`
 * Compile, n'envoie que les fichiers modifiés depuis le dernier envoi (une seule connexion SSH,
 * donc un seul mot de passe), puis vérifie l'archive sur le serveur avant de la décompresser.
 * Ni .env ni base de données ne sont envoyés : les comptes et les réglages en ligne restent intacts.
 * `npm run deploy -- --dry-run` prépare l'archive sans rien envoyer.
 */
const { execSync, execFileSync, spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const { dirname, join } = require('node:path');

const SERVER = 'gymora@ssh-gymora.alwaysdata.net';
const SITE = 'https://gymora.alwaysdata.net';
const LOCK = 'backend/package-lock.json';
// Liste explicite, comme dans package.js : rien d'autre ne peut partir par accident
const PATHS = [
  'backend/src',
  'backend/db',
  'backend/scripts',
  'backend/package.json',
  LOCK,
  'frontend/dist/gymora/browser',
];

const root = join(__dirname, '..');
const deploy = join(root, 'deploy');
const record = join(deploy, 'sent.json');
const sha256 = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function filesIn(path) {
  if (fs.statSync(join(root, path)).isFile()) return [path];
  return fs.readdirSync(join(root, path)).flatMap((name) => filesIn(`${path}/${name}`));
}

execSync('npm run build', { cwd: root, stdio: 'inherit' });

const sent = fs.existsSync(record) ? JSON.parse(fs.readFileSync(record, 'utf8')) : {};
const current = Object.fromEntries(
  PATHS.flatMap(filesIn).map((file) => [file, sha256(join(root, file))]),
);
const changed = Object.keys(current).filter((file) => current[file] !== sent[file]);
if (!changed.length) {
  console.log(`\nNothing to send: ${SITE} is already up to date.`);
  process.exit(0);
}

const stage = join(deploy, 'update');
fs.rmSync(stage, { recursive: true, force: true });
for (const file of changed) {
  const target = join(stage, 'gymora', file);
  fs.mkdirSync(dirname(target), { recursive: true });
  fs.copyFileSync(join(root, file), target);
}
execFileSync('tar', ['-czf', 'update.tar.gz', 'gymora'], { cwd: stage, stdio: 'inherit' });
const archive = join(stage, 'update.tar.gz');
console.log(`\n${changed.length} changed files, ${Math.ceil(fs.statSync(archive).size / 1024)} KB`);
for (const file of changed) console.log(`  ${file}`);
if (process.argv.includes('--dry-run')) process.exit(0);

const steps = [
  'cat > update.tar.gz',
  `echo '${sha256(archive)}  update.tar.gz' | sha256sum -c`,
  'tar -xzf update.tar.gz',
  'rm update.tar.gz',
];
if (changed.includes(LOCK)) {
  steps.push('cd gymora/backend', 'NODEJS_VERSION=24 npm ci --omit=dev --no-audit --no-fund');
}

let done = false;
for (let attempt = 1; attempt <= 3 && !done; attempt++) {
  console.log(`\nSending to ${SITE} (try ${attempt} of 3). Type the alwaysdata password:`);
  const input = fs.openSync(archive, 'r');
  const ssh = spawnSync('ssh', ['-o', 'ServerAliveInterval=5', SERVER, steps.join(' && ')], {
    stdio: [input, 'inherit', 'inherit'],
  });
  fs.closeSync(input);
  done = ssh.status === 0;
}
if (!done) {
  console.error('\nDEPLOY-FAILED: the update was not confirmed. Run the command again.');
  process.exit(1);
}

fs.writeFileSync(record, JSON.stringify(current, null, 2));
console.log(`\nDEPLOY-DONE: ${SITE}`);
if (changed.some((file) => file.startsWith('backend/src/') || file === LOCK)) {
  console.log('The API changed: restart the site in alwaysdata (Web > Sites > Restart).');
}
