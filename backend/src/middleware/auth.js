import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { HttpError } from '../utils/validate.js';

/** Génère un jeton JWT pour un utilisateur */
export function signToken(user) {
  return jwt.sign({ sub: String(user.id), tv: user.tokenVersion }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

/**
 * Middleware : exige un en-tête « Authorization: Bearer <jwt> » valide.
 * Le numéro de version du jeton (tv) permet de révoquer toutes les sessions (« log out from all devices »).
 */
export function requireAuth(store) {
  return async (req, _res, next) => {
    const header = req.get('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return next(new HttpError(401, 'Authentication required.'));
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret);
    } catch {
      return next(new HttpError(401, 'Invalid or expired session. Please log in again.'));
    }
    const user = await store.getUserAuth(Number(payload.sub));
    if (!user || user.tokenVersion !== payload.tv)
      return next(new HttpError(401, 'Session revoked. Please log in again.'));
    req.user = user;
    next();
  };
}

/** Middleware (après requireAuth) : réserve une route à certains rôles (member, coach, receptionist) */
export function requireRole(...roles) {
  return (req, _res, next) =>
    roles.includes(req.user?.role)
      ? next()
      : next(new HttpError(403, 'You do not have access to this page.'));
}
