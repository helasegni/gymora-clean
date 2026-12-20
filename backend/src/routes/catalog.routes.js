import { Router } from 'express';
import { MUSCLE_GROUPS, YEARLY_DISCOUNT } from '../data/catalog.js';

/** Routes publiques du catalogue : exercices, compléments, formules, coachs */
export function catalogRoutes(store) {
  const r = Router();

  // GET /api/exercises?muscle=chest&difficulty=easy&q=press
  r.get('/exercises', async (req, res) => {
    const { muscle, difficulty } = req.query;
    const q = String(req.query.q ?? '')
      .trim()
      .toLowerCase();
    const list = (await store.listExercises()).filter(
      (e) =>
        (!muscle || (MUSCLE_GROUPS[muscle] ?? [muscle]).includes(e.muscle)) &&
        (!difficulty || e.difficulty === difficulty) &&
        (!q ||
          e.name.toLowerCase().includes(q) ||
          e.muscle.includes(q) ||
          e.equipment.toLowerCase().includes(q)),
    );
    res.json(list);
  });

  // GET /api/products?category=proteins&featured=true
  r.get('/products', async (req, res) => {
    const { category, featured } = req.query;
    const list = (await store.listProducts()).filter(
      (p) => (!category || p.category === category) && (featured !== 'true' || p.featured),
    );
    res.json(list);
  });

  // GET /api/plans → { yearlyDiscount, plans }
  r.get('/plans', async (_req, res) => {
    res.json({ yearlyDiscount: YEARLY_DISCOUNT, plans: await store.listPlans() });
  });

  // GET /api/coaches
  r.get('/coaches', async (_req, res) => {
    res.json(await store.listCoaches());
  });

  return r;
}
