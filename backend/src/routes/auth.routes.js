import { Router } from 'express';
import { requireAuth, signToken } from '../middleware/auth.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import {
  EMAIL_RE,
  HttpError,
  MIN_PASSWORD,
  defaultProfile,
  validateRegistration,
} from '../utils/validate.js';
import { createAttemptLimiter } from '../utils/attempts.js';
import { addDays } from '../utils/dates.js';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { resetPasswordEmail, twoFactorEmail } from '../services/mailer.js';

/** Durée de validité d'un lien de réinitialisation, et délai minimal entre deux envois */
const RESET_MINUTES = 30;
const RESET_COOLDOWN_MS = 60_000;
const hashToken = (token) => createHash('sha256').update(token).digest('hex');

/** Vérification en deux étapes : validité d'un code, essais autorisés, délai avant un renvoi */
const TWO_FACTOR_MINUTES = 10;
const TWO_FACTOR_ATTEMPTS = 5;
const TWO_FACTOR_RESEND_MS = 30_000;

/** Connexion : essais autorisés en 15 minutes, par compte depuis une même adresse, puis par adresse */
const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_ATTEMPTS = 5;
const LOGIN_ATTEMPTS_PER_IP = 60;

/** Empreinte d'un code, liée à sa tentative (un code ne vaut que pour son challenge) */
const hashCode = (challenge, code) =>
  createHash('sha256').update(`${challenge}:${code}`).digest('hex');
/** « sa***@gmail.com » : adresse affichée sur la page de saisie du code */
function maskEmail(email) {
  const [name, domain] = email.split('@');
  return `${name.slice(0, 2)}${'*'.repeat(Math.max(3, name.length - 2))}@${domain}`;
}

/** /api/auth : inscription, connexion (avec vérification en deux étapes), mot de passe */
export function authRoutes(store, mailer, checkEmail) {
  const r = Router();
  const accountAttempts = createAttemptLimiter({ max: LOGIN_ATTEMPTS, windowMs: LOGIN_WINDOW_MS });
  const ipAttempts = createAttemptLimiter({
    max: LOGIN_ATTEMPTS_PER_IP,
    windowMs: LOGIN_WINDOW_MS,
  });
  const accountKey = (req, email) => `${req.ip}|${email}`;

  /** Refuse la connexion après trop d'essais, que le compte existe ou non */
  function checkLoginAttempts(req, email) {
    const wait = Math.max(
      accountAttempts.waitSeconds(accountKey(req, email)),
      ipAttempts.waitSeconds(req.ip),
    );
    if (!wait) return;
    const minutes = Math.ceil(wait / 60);
    throw new HttpError(
      429,
      `Too many attempts. Please try again in ${minutes} minute${minutes > 1 ? 's' : ''}.`,
    );
  }

  /** Sans SMTP, aucun e-mail ne part : le dire plutôt que d'annoncer un envoi qui n'a pas eu lieu */
  function requireMailer() {
    if (!mailer.configured)
      throw new HttpError(503, "We can't send emails right now. Please try again later.");
  }

  /** Envoie un code à 6 chiffres par e-mail. Sans challenge : nouvelle tentative (renvoie le challenge). */
  async function sendCode(userId, purpose, challenge = null) {
    requireMailer();
    const user = await store.getUserAuth(userId);
    const profile = await store.getProfile(userId);
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const expiresAt = new Date(Date.now() + TWO_FACTOR_MINUTES * 60_000).toISOString();
    if (challenge) {
      await store.renewTwoFactorCode(hashToken(challenge), hashCode(challenge, code), expiresAt);
    } else {
      challenge = randomBytes(32).toString('base64url');
      await store.createTwoFactorCode({
        userId,
        purpose,
        challengeHash: hashToken(challenge),
        codeHash: hashCode(challenge, code),
        expiresAt,
      });
    }
    try {
      await mailer.send({
        to: user.email,
        ...twoFactorEmail(profile.firstName || profile.username, code, TWO_FACTOR_MINUTES, purpose),
      });
    } catch (err) {
      console.error(`Envoi du code de vérification impossible : ${err.message}`);
      throw new HttpError(502, "We couldn't send the verification email. Please try again later.");
    }
    return { challenge, email: maskEmail(user.email) };
  }

  /**
   * Vérifie un code : tentative encore valable, 5 essais au plus, comparaison à temps constant.
   * @returns {Promise<number>} identifiant du compte
   */
  async function checkCode(purpose, challenge, code) {
    const challengeHash = hashToken(String(challenge ?? ''));
    const attempt = await store.findTwoFactorCode(challengeHash, purpose);
    if (!attempt)
      throw new HttpError(
        400,
        purpose === 'login'
          ? 'This code has expired. Please log in again.'
          : 'This code has expired. Request a new one.',
      );
    if (attempt.attempts >= TWO_FACTOR_ATTEMPTS) {
      await store.clearTwoFactorCodes(attempt.userId);
      throw new HttpError(429, 'Too many incorrect codes. Please start again.');
    }
    const given = Buffer.from(hashCode(String(challenge), String(code ?? '').trim()), 'hex');
    if (!timingSafeEqual(given, Buffer.from(attempt.codeHash, 'hex'))) {
      await store.countTwoFactorFailure(challengeHash);
      const left = TWO_FACTOR_ATTEMPTS - attempt.attempts - 1;
      throw new HttpError(
        400,
        left > 0
          ? `Incorrect code. ${left} attempt${left > 1 ? 's' : ''} left.`
          : 'Incorrect code. Please start again.',
      );
    }
    await store.clearTwoFactorCodes(attempt.userId);
    return attempt.userId;
  }

  // POST /api/auth/register  { username, email, gender, password } → { token, profile }
  r.post('/register', async (req, res) => {
    const { username, email, password, gender } = validateRegistration(req.body);
    if (await store.findUserByEmail(email))
      throw new HttpError(409, 'An account already exists with this email.');
    await checkEmail(email); // le domaine doit pouvoir recevoir des e-mails

    const id = await store.createUser({
      email,
      passwordHash: await hashPassword(password),
      profile: { ...defaultProfile(), username, firstName: username, email, gender },
    });
    // Abonnement Basic offert à l'inscription
    await store.setSubscription(id, {
      planId: 'basic',
      billing: 'monthly',
      nextBilling: addDays(new Date(), 30).toISOString(),
    });

    const user = await store.getUserAuth(id);
    res.status(201).json({ token: signToken(user), profile: await store.getProfile(id) });
  });

  // POST /api/auth/login  { email, password }
  // → { token, profile }, ou { twoFactor: true, challenge, email } si la vérification en deux étapes est active
  r.post('/login', async (req, res) => {
    const email = String(req.body?.email ?? '')
      .trim()
      .toLowerCase();
    const password = String(req.body?.password ?? '');
    checkLoginAttempts(req, email);
    // Compté avant la vérification : des essais simultanés ne contournent pas la limite
    accountAttempts.add(accountKey(req, email));
    const user = email ? await store.findUserByEmail(email) : null;
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      ipAttempts.add(req.ip);
      throw new HttpError(401, 'Incorrect email or password.');
    }
    // Avec la double authentification, les essais ne sont oubliés qu'une fois le code validé
    if (user.twoFactor) {
      const { challenge, email: masked } = await sendCode(user.id, 'login');
      return res.json({ twoFactor: true, challenge, email: masked });
    }
    accountAttempts.clear(accountKey(req, email));
    res.json({ token: signToken(user), profile: await store.getProfile(user.id) });
  });

  // POST /api/auth/login/verify  { challenge, code } → { token, profile }
  r.post('/login/verify', async (req, res) => {
    const userId = await checkCode('login', req.body?.challenge, req.body?.code);
    const user = await store.getUserAuth(userId);
    accountAttempts.clear(accountKey(req, user.email));
    res.json({ token: signToken(user), profile: await store.getProfile(userId) });
  });

  // POST /api/auth/login/resend  { challenge } : nouveau code pour la même tentative (30 s entre deux envois)
  r.post('/login/resend', async (req, res) => {
    const challenge = String(req.body?.challenge ?? '');
    const attempt = await store.findTwoFactorCode(hashToken(challenge), 'login');
    if (!attempt) throw new HttpError(400, 'This code has expired. Please log in again.');
    if (Date.now() - Date.parse(attempt.createdAt) < TWO_FACTOR_RESEND_MS)
      throw new HttpError(429, 'Please wait a few seconds before asking for a new code.');
    const { email } = await store.getUserAuth(attempt.userId);
    checkLoginAttempts(req, email); // chaque nouveau code redonne 5 essais
    accountAttempts.add(accountKey(req, email));
    await sendCode(attempt.userId, 'login', challenge);
    res.status(204).end();
  });

  // POST /api/auth/2fa/setup : envoie un code pour activer la vérification en deux étapes
  r.post('/2fa/setup', requireAuth(store), async (req, res) => {
    if (req.user.twoFactor)
      throw new HttpError(409, 'Two-factor authentication is already enabled.');
    res.json(await sendCode(req.user.id, 'enable'));
  });

  // POST /api/auth/2fa/enable  { challenge, code } → profil (twoFactor: true)
  r.post('/2fa/enable', requireAuth(store), async (req, res) => {
    const userId = await checkCode('enable', req.body?.challenge, req.body?.code);
    if (userId !== req.user.id) throw new HttpError(400, 'Invalid code.');
    await store.setTwoFactor(userId, true);
    res.json(await store.getProfile(userId));
  });

  // POST /api/auth/2fa/disable  { password } → profil (twoFactor: false)
  r.post('/2fa/disable', requireAuth(store), async (req, res) => {
    if (!(await verifyPassword(String(req.body?.password ?? ''), req.user.passwordHash)))
      throw new HttpError(400, 'Your password is incorrect.');
    await store.setTwoFactor(req.user.id, false);
    await store.clearTwoFactorCodes(req.user.id);
    res.json(await store.getProfile(req.user.id));
  });

  // POST /api/auth/forgot-password  { email }
  // Envoie un lien à usage unique. La réponse est identique que le compte existe ou non,
  // pour ne pas révéler quelles adresses sont inscrites.
  r.post('/forgot-password', async (req, res) => {
    const email = String(req.body?.email ?? '').trim();
    if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Please enter a valid email address.');
    requireMailer();
    const message = `If an account exists for ${email}, a reset link is on its way. It is valid for ${RESET_MINUTES} minutes.`;

    const user = await store.findUserByEmail(email);
    const last = user ? await store.lastPasswordReset(user.id) : null;
    if (!user || (last && Date.now() - Date.parse(last) < RESET_COOLDOWN_MS)) {
      return res.json({ message });
    }
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + RESET_MINUTES * 60_000).toISOString();
    await store.createPasswordReset(user.id, hashToken(token), expiresAt);

    const profile = await store.getProfile(user.id);
    const link = `${config.appUrl}/reset-password?token=${token}`;
    try {
      await mailer.send({
        to: user.email,
        ...resetPasswordEmail(profile.firstName || profile.username, link, RESET_MINUTES),
      });
    } catch (err) {
      await store.clearPasswordResets(user.id); // permet de redemander un lien tout de suite
      console.error(`Envoi de l'e-mail de réinitialisation impossible : ${err.message}`);
      throw new HttpError(502, "We couldn't send the email right now. Please try again later.");
    }
    res.json({ message });
  });

  // POST /api/auth/reset-password/verify  { token } → 204 si le lien est encore valable
  r.post('/reset-password/verify', async (req, res) => {
    if (!(await store.findPasswordReset(hashToken(String(req.body?.token ?? ''))))) {
      throw new HttpError(400, 'This reset link is invalid or has expired.');
    }
    res.status(204).end();
  });

  // POST /api/auth/reset-password  { token, password }
  // Change le mot de passe, invalide le lien et déconnecte toutes les sessions ouvertes.
  r.post('/reset-password', async (req, res) => {
    const { token = '', password = '' } = req.body ?? {};
    if (String(password).length < MIN_PASSWORD) {
      throw new HttpError(
        400,
        `The new password must contain at least ${MIN_PASSWORD} characters.`,
      );
    }
    const userId = await store.findPasswordReset(hashToken(String(token)));
    if (!userId) throw new HttpError(400, 'This reset link is invalid or has expired.');
    await store.setPassword(userId, await hashPassword(String(password)));
    await store.bumpTokenVersion(userId);
    await store.clearPasswordResets(userId);
    res.json({ message: 'Your password has been reset. You can now log in.' });
  });

  // PUT /api/auth/password  { currentPassword, newPassword }
  r.put('/password', requireAuth(store), async (req, res) => {
    const { currentPassword = '', newPassword = '' } = req.body ?? {};
    if (String(newPassword).length < MIN_PASSWORD) {
      throw new HttpError(
        400,
        `The new password must contain at least ${MIN_PASSWORD} characters.`,
      );
    }
    if (!(await verifyPassword(String(currentPassword), req.user.passwordHash))) {
      throw new HttpError(400, 'Your current password is incorrect.');
    }
    await store.setPassword(req.user.id, await hashPassword(String(newPassword)));
    res.json({ message: 'Password updated.' });
  });

  // POST /api/auth/logout-all : invalide tous les jetons existants de l'utilisateur
  r.post('/logout-all', requireAuth(store), async (req, res) => {
    await store.bumpTokenVersion(req.user.id);
    res.status(204).end();
  });

  return r;
}
