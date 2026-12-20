import { Router } from 'express';
import { HttpError, mergeProfile } from '../utils/validate.js';
import { verifyPassword } from '../utils/password.js';
import { deleteMemberAccount } from '../services/accounts.js';

/** /api/profile : profil de l'adhérent connecté (Dashboard « Your Stats » et Settings) */
export function profileRoutes(store, mailer, checkEmail) {
  const r = Router();

  // GET /api/profile
  r.get('/', async (req, res) => {
    res.json(await store.getProfile(req.user.id));
  });

  // PUT /api/profile  (mise à jour partielle : seuls les champs envoyés sont modifiés)
  r.put('/', async (req, res) => {
    const current = await store.getProfile(req.user.id);
    // le compte de l'accueil est identifié par son rôle : ni nom d'utilisateur ni genre modifiables
    const body =
      req.user.role === 'receptionist' && req.body && typeof req.body === 'object'
        ? { ...req.body, username: undefined, gender: undefined }
        : req.body;
    const next = mergeProfile(current, body);
    const coaches = await store.listCoaches();
    if (next.preferredCoachId && !coaches.some((c) => c.id === next.preferredCoachId))
      throw new HttpError(400, 'Unknown coach.');
    if (next.email !== current.email) {
      const owner = await store.findUserByEmail(next.email);
      if (owner && owner.id !== req.user.id)
        throw new HttpError(409, 'This email is already used by another account.');
      await checkEmail(next.email);
    }
    await store.updateProfile(req.user.id, next);
    res.json(await store.getProfile(req.user.id));
  });

  // DELETE /api/profile  { password } : l'adhérent supprime définitivement son compte
  r.delete('/', async (req, res) => {
    if (req.user.role !== 'member')
      throw new HttpError(403, 'Staff accounts are managed by the gym administration.');
    if (!(await verifyPassword(String(req.body?.password ?? ''), req.user.passwordHash)))
      throw new HttpError(400, 'Your password is incorrect.');
    await deleteMemberAccount(store, mailer, req.user.id);
    res.status(204).end();
  });

  return r;
}
