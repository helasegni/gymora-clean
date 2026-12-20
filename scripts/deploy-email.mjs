/**
 * Copie les réglages d'envoi d'e-mails de backend/.env vers le site hébergé : `npm run deploy:email`
 * À lancer après `npm run setup-email`. Les autres réglages en ligne sont conservés, rien de secret
 * n'est affiché, et la connexion au serveur d'e-mails est testée depuis l'hébergement.
 */
import { spawnSync } from 'node:child_process';
import { readEnv } from '../backend/scripts/env-file.js';

const SERVER = 'gymora@ssh-gymora.alwaysdata.net';
const KEYS = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'];

const values = KEYS.map((key) => [key, readEnv(key)]);
const missing = values.filter(([, value]) => !value).map(([key]) => key);
if (missing.length) {
  console.error(`Missing in backend/.env: ${missing.join(', ')}. Run "npm run setup-email" first.`);
  process.exit(1);
}

// Guillemets doubles uniquement : ce code est placé entre apostrophes dans la commande distante
const check = `
import nodemailer from "nodemailer";
const { SMTP_HOST: host, SMTP_PORT: port, SMTP_USER: user, SMTP_PASS: pass } = process.env;
const secure = Number(port) === 465;
try {
  await nodemailer.createTransport({ host, port, secure, requireTLS: true, auth: { user, pass } }).verify();
  console.log("EMAIL-LOGIN-OK");
} catch (err) {
  console.log("EMAIL-LOGIN-FAILED: " + (err.response ?? err.message));
}`;

// Nouveau fichier complet, puis remplacement : .env n'est jamais à moitié écrit
const remote = [
  'cd gymora/backend',
  'umask 077',
  'test -f .env',
  'cat > .env.email',
  `test "$(grep -c = .env.email)" -eq ${KEYS.length}`,
  `{ grep -vE '^(${KEYS.join('|')})=' .env; cat .env.email; } > .env.new`,
  'mv .env.new .env',
  'rm .env.email',
  'echo SETTINGS-SAVED',
  `NODEJS_VERSION=24 node --env-file=.env --input-type=module -e '${check}'`,
].join(' && ');

if (process.argv.includes('--print')) {
  console.log(remote);
  process.exit(0);
}

console.log('Sending the email settings to the hosted site. Type the alwaysdata password:');
const ssh = spawnSync('ssh', ['-o', 'ServerAliveInterval=5', SERVER, remote], {
  input: values.map(([key, value]) => `${key}=${value}\n`).join(''),
  stdio: ['pipe', 'inherit', 'inherit'],
});
if (ssh.status !== 0) {
  console.error('\nEMAIL-DEPLOY-FAILED: run the command again.');
  process.exit(1);
}
console.log('\nEMAIL-DEPLOY-DONE. Restart the site in alwaysdata (Web > Sites > Restart).');
