import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import { config } from './config.js';
import { requireAuth, requireRole } from './middleware/auth.js';
import { HttpError } from './utils/validate.js';
import { authRoutes } from './routes/auth.routes.js';
import { profileRoutes } from './routes/profile.routes.js';
import { catalogRoutes } from './routes/catalog.routes.js';
import { favoritesRoutes } from './routes/favorites.routes.js';
import { sessionsRoutes } from './routes/sessions.routes.js';
import { subscriptionRoutes } from './routes/subscription.routes.js';
import { ordersRoutes } from './routes/orders.routes.js';
import { contactRoutes } from './routes/contact.routes.js';
import { calendarRoutes } from './routes/calendar.routes.js';
import { notificationsRoutes } from './routes/notifications.routes.js';
import { coachRoutes } from './routes/coach.routes.js';
import { receptionRoutes } from './routes/reception.routes.js';
import { birthdayRoutes } from './routes/birthday.routes.js';
import { createMailer } from './services/mailer.js';
import { checkEmailDomain } from './services/email-check.js';

/** Build Angular (ng build) servi en production par la même application */
const ANGULAR_DIST = fileURLToPath(new URL('../../frontend/dist/gymora/browser', import.meta.url));

/** Construit l'application Express à partir d'un stockage (SQLite) et d'un service d'e-mails */
export function createApp(store, { mailer = createMailer(), checkEmail = checkEmailDomain } = {}) {
  const app = express();
  const auth = requireAuth(store);

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy); // req.ip = adresse du visiteur derrière un hébergeur
  app.use(compression()); // gzip des réponses (JS, CSS, JSON) : ~70 % de données en moins
  app.use(cors());
  app.use(express.json({ limit: '2mb' })); // 2 Mo : photo de profil encodée en base64

  // ----- API REST
  app.get('/api/health', (_req, res) => res.json({ status: 'ok', storage: store.name }));
  app.use('/api/auth', authRoutes(store, mailer, checkEmail));
  app.use('/api', catalogRoutes(store)); // public : exercises, products, plans, coaches
  app.use('/api/calendar', calendarRoutes(store)); // public : horaires, jours fériés, fermetures
  // tous les comptes
  app.use('/api/profile', auth, profileRoutes(store, mailer, checkEmail));
  app.use('/api/notifications', auth, notificationsRoutes(store));
  // espace adhérent
  const member = [auth, requireRole('member')];
  app.use('/api/favorites', member, favoritesRoutes(store));
  app.use('/api/sessions', member, sessionsRoutes(store));
  app.use('/api/subscription', member, subscriptionRoutes(store));
  app.use('/api/orders', member, ordersRoutes(store));
  app.use('/api/contact', member, contactRoutes(store));
  app.use('/api/birthday', member, birthdayRoutes(store));
  // interfaces du personnel
  app.use('/api/coach', auth, requireRole('coach'), coachRoutes(store));
  app.use(
    '/api/reception',
    auth,
    requireRole('receptionist'),
    receptionRoutes(store, mailer, checkEmail),
  );
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Endpoint not found.')));

  // ----- Frontend Angular compilé (optionnel) : fichiers statiques + routes SPA
  if (existsSync(ANGULAR_DIST)) {
    app.use(
      express.static(ANGULAR_DIST, {
        setHeaders(res, path) {
          // fichiers du build avec empreinte (main-XXXX.js…) : cache d'un an ; index.html : toujours revalidé ; images : 1 jour
          if (/-[A-Z0-9]{8}\.(js|css)$/.test(path))
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          else if (path.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
          else res.setHeader('Cache-Control', 'public, max-age=86400');
        },
      }),
    );
    app.use((req, res, next) =>
      req.method === 'GET' ? res.sendFile('index.html', { root: ANGULAR_DIST }) : next(),
    );
  }

  // ----- Gestion centralisée des erreurs → { error: message }
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed')
      return res.status(400).json({ error: 'Invalid JSON body.' });
    if (err.type === 'entity.too.large')
      return res.status(413).json({ error: 'Request body is too large.' });
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}
