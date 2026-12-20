import { config } from './config.js';
import { openStore } from './db/index.js';
import { createApp } from './app.js';
import { startLiveDb } from './services/live-db.js';
import { loadJwtSecret } from './services/jwt-secret.js';
import { createMailer } from './services/mailer.js';
import { startScheduler } from './services/scheduler.js';

// En ligne, le mot de passe de démonstration écrit dans le code ne doit jamais servir
if (process.env.NODE_ENV === 'production' && !config.demoPassword) {
  console.error(
    'DEMO_PASSWORD manquant : lancez « npm run setup-online -- https://adresse-du-site ».',
  );
  process.exit(1);
}
if (!config.jwtSecretGiven) config.jwtSecret = loadJwtSecret(config.jwtSecretFile);

const store = await openStore();
const mailer = createMailer();
const app = createApp(store, { mailer });
if (!mailer.configured) {
  console.log(
    'E-mails : SMTP non configuré (lancez « npm run setup-email »), codes et liens ne peuvent pas être envoyés.',
  );
}

const server = app.listen(config.port, config.host, (err) => {
  if (err) {
    // ex. port déjà utilisé
    console.error(`Impossible de démarrer l'API sur le port ${config.port} : ${err.message}`);
    process.exit(1);
  }
  console.log(`Gymora API → http://localhost:${config.port}/api  (stockage : ${store.name})`);
});
// Rappels par e-mail (jours fériés, anniversaires) : au démarrage puis toutes les heures
const stopScheduler = startScheduler(store, mailer);
// Répond aux commandes watch-db et edit-db
const stopLiveDb = startLiveDb(config.dbFile);

// Arrêt propre (Ctrl+C)
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    stopScheduler();
    stopLiveDb();
    server.close(() => store.close().then(() => process.exit(0)));
  });
}
