import { Router } from 'express';
import { HttpError } from '../utils/validate.js';
import { birthdayStatus, claimBirthdayReward } from '../services/birthday.js';

/** /api/birthday : barre protéinée offerte le jour de l'anniversaire (abonnement actif requis) */
export function birthdayRoutes(store) {
  const r = Router();

  // GET /api/birthday → { birthday, activeMembership, eligible, availableUntil, reward }
  r.get('/', async (req, res) => {
    res.json(await birthdayStatus(store, req.user.id));
  });

  // POST /api/birthday/claim → { reward } : code à présenter à l'accueil dans les 48 h
  r.post('/claim', async (req, res) => {
    const result = await claimBirthdayReward(store, req.user.id);
    if (result.error) throw new HttpError(result.error.status, result.error.message);
    res.status(result.existing ? 200 : 201).json(await birthdayStatus(store, req.user.id));
  });

  return r;
}
