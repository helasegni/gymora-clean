/**
 * Configure l'envoi des e-mails avec Gmail ou Brevo : `npm run setup-email`.
 * Demande les identifiants d'envoi, envoie un e-mail de test, puis enregistre le tout dans
 * backend/.env (fichier ignoré par Git).
 */
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import nodemailer from 'nodemailer';
import { EMAIL_RE } from '../src/utils/validate.js';
import { updateEnv } from './env-file.js';

if (!process.stdin.isTTY) {
  console.error('Run this command in a terminal: it asks for your email sending details.');
  process.exit(1);
}

/** Sortie que l'on peut couper, pour ne pas afficher le mot de passe pendant la saisie */
let muted = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!muted) process.stdout.write(chunk);
    done();
  },
});
const rl = createInterface({ input: process.stdin, output, terminal: true });
const ask = async (question) => (await rl.question(question)).trim();
async function askHidden(question) {
  process.stdout.write(question);
  muted = true;
  const answer = await ask('');
  muted = false;
  process.stdout.write('\n');
  return answer;
}
function stop(reason) {
  console.error(`\nNothing saved: ${reason}`);
  process.exit(1);
}

async function askGmail() {
  console.log(`
1. Turn on 2-Step Verification on the Google account that will send the emails.
2. Create an app password at https://myaccount.google.com/apppasswords
   (a 16-letter code, not the normal Gmail password).
`);
  const user = await ask('Gmail address: ');
  if (!EMAIL_RE.test(user)) stop('the Gmail address is not valid.');
  // Google affiche le code par groupes de 4 lettres ; un collage peut ajouter des caractères invisibles
  const pass = (await askHidden('App password (hidden): ')).replace(/[^\x21-\x7e]/g, '');
  if (!/^[a-z]{16}$/i.test(pass))
    stop(
      `the app password must be the 16-letter code from Google (received ${pass.length} characters${/[^a-z]/i.test(pass) ? ', not only letters' : ''}).`,
    );
  return { host: 'smtp.gmail.com', port: 465, user, pass, from: user };
}

async function askBrevo() {
  console.log(`
1. Create a free account at https://www.brevo.com
2. Add and confirm your sender address: Settings > Senders
3. Open Settings > SMTP & API > SMTP, and generate an SMTP key
   (an SMTP key, not an API key).
`);
  const from = await ask('Sender address confirmed in Brevo: ');
  if (!EMAIL_RE.test(from)) stop('the sender address is not valid.');
  const user = await ask('SMTP login shown in Brevo: ');
  if (!EMAIL_RE.test(user)) stop('the SMTP login must look like an email address.');
  const pass = await askHidden('SMTP key (hidden): ');
  if (!/^\S{20,}$/.test(pass)) stop('the SMTP key is missing or incomplete.');
  return { host: 'smtp-relay.brevo.com', port: 587, user, pass, from };
}

console.log('\nGymora email setup\n\n  1. Gmail\n  2. Brevo\n');
const choice = await ask('Send emails with (1 or 2): ');
if (choice !== '1' && choice !== '2') stop('answer 1 for Gmail or 2 for Brevo.');
const smtp = choice === '1' ? await askGmail() : await askBrevo();
const to = await ask('Send a test email to: ');
if (!EMAIL_RE.test(to)) stop('the test address is not valid.');
rl.close();
console.log('\nSending the test email...');

try {
  await nodemailer
    .createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      requireTLS: true, // le mot de passe n'est jamais envoyé en clair
      auth: { user: smtp.user, pass: smtp.pass },
    })
    .sendMail({
      from: `Gymora <${smtp.from}>`,
      to,
      subject: 'Gymora emails are working',
      text: 'Verification codes and password reset links can now be sent from Gymora.',
    });
} catch (err) {
  stop(
    err.code === 'EAUTH'
      ? 'the address, login or password was refused. Check them and try again.'
      : `the test email could not be sent (${err.message}).`,
  );
}

// Remplace seulement les clés de l'e-mail : les autres réglages du fichier sont conservés
const values = {
  SMTP_HOST: smtp.host,
  SMTP_PORT: String(smtp.port),
  SMTP_USER: smtp.user,
  SMTP_PASS: smtp.pass,
  MAIL_FROM: `"Gymora <${smtp.from}>"`,
};
updateEnv(values);
console.log(`
Done. Settings saved, and a test email is on its way to ${to}.
If it doesn't arrive, check your spam folder.
Restart the server to use the new settings.`);
