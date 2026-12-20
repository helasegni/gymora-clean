import { Router } from 'express';
import { HttpError } from '../utils/validate.js';

/** /api/favorites : exercices favoris de l'adhérent */
export function favoritesRoutes(store) {
  const r = Router();

  // GET /api/favorites → ["e0", "e4", ...]
  r.get('/', async (req, res) => {
    res.json(await store.listFavorites(req.user.id));
  });

  // PUT /api/favorites/:exerciseId
  r.put('/:exerciseId', async (req, res) => {
    const { exerciseId } = req.params;
    const exists = (await store.listExercises()).some((e) => e.id === exerciseId);
    if (!exists) throw new HttpError(404, 'Exercise not found.');
    await store.addFavorite(req.user.id, exerciseId);
    res.status(204).end();
  });

  // DELETE /api/favorites/:exerciseId
  r.delete('/:exerciseId', async (req, res) => {
    await store.removeFavorite(req.user.id, req.params.exerciseId);
    res.status(204).end();
  });

  return r;
}
