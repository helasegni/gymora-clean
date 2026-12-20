import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

/** Valeur d'exemple de .env.example : publique, donc jamais utilisée pour signer des jetons */
const EXAMPLE_SECRET = 'change-me-gymora-secret';
const givenSecret = process.env.JWT_SECRET === EXAMPLE_SECRET ? '' : process.env.JWT_SECRET;

/** Configuration lue depuis les variables d'environnement (fichier .env) */
export const config = {
  port: Number(process.env.PORT ?? 3000),
  /** Adresse d'écoute imposée par certains hébergeurs (par défaut : toutes les interfaces) */
  host: process.env.HOST || process.env.IP || undefined,
  /** Nombre de proxys devant l'API (1 chez un hébergeur), pour connaître l'adresse des visiteurs */
  trustProxy: Number(process.env.TRUST_PROXY ?? 0),
  /** Secret des jetons. Sans JWT_SECRET, index.js le remplace par celui du fichier jwtSecretFile. */
  jwtSecret: givenSecret || randomBytes(48).toString('base64url'),
  jwtSecretGiven: Boolean(givenSecret),
  jwtSecretFile: fileURLToPath(new URL('../data/jwt-secret', import.meta.url)),
  jwtExpiresIn: '7d',
  /** Fichier de la base SQLite (relatif au dossier backend/) */
  dbFile: fileURLToPath(new URL(`../${process.env.DB_FILE ?? 'data/gymora.db'}`, import.meta.url)),
  /** Mot de passe des comptes de démonstration créés au premier démarrage */
  demoPassword: process.env.DEMO_PASSWORD || '',
  /** Adresse du site, utilisée dans les liens envoyés par e-mail */
  appUrl: (process.env.APP_URL ?? `http://localhost:${process.env.PORT ?? 3000}`).replace(
    /\/$/,
    '',
  ),
  /** Serveur d'envoi des e-mails (SMTP). Sans SMTP_HOST, aucun code ni lien ne peut être envoyé. */
  smtp: {
    host: process.env.SMTP_HOST ?? '',
    port: Number(process.env.SMTP_PORT ?? 587),
    user: process.env.SMTP_USER ?? '',
    pass: process.env.SMTP_PASS ?? '',
  },
  mailFrom: process.env.MAIL_FROM ?? process.env.SMTP_USER ?? 'Gymora <no-reply@gymora.tn>',
};
