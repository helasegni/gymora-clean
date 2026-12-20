/**
 * Prépare backend/.env pour un site en ligne : `npm run setup-online -- https://adresse-du-site`.
 * Le mot de passe des comptes de démonstration est créé au hasard, et conservé si la commande est relancée.
 */
import { randomInt } from 'node:crypto';
import { readEnv, updateEnv } from './env-file.js';

/** Sans les caractères faciles à confondre (0/o, 1/l/i) */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const randomPassword = (length = 14) =>
  Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

const address = URL.canParse(process.argv[2] ?? '') ? new URL(process.argv[2]) : null;
if (address?.protocol !== 'https:') {
  console.error('Give the address of the site, for example:');
  console.error('  npm run setup-online -- https://my-account.alwaysdata.net');
  process.exit(1);
}

const demoPassword = readEnv('DEMO_PASSWORD') || randomPassword();
updateEnv({
  NODE_ENV: 'production',
  APP_URL: address.origin,
  TRUST_PROXY: '1',
  TZ: 'Africa/Tunis', // horaires de la salle
  DEMO_PASSWORD: demoPassword,
});

console.log(`
Done. Gymora is set up for ${address.origin}

Password of the demo accounts (@gymora.tn) on this site: ${demoPassword}
It is saved in backend/.env. Share it only with people who should use these accounts.

Next: run "npm run setup-email", then start or restart the site.`);
