import { Router } from 'express';
import { HttpError } from '../utils/validate.js';

/** /api/orders : commandes de compléments (validation du panier) */
export function ordersRoutes(store) {
  const r = Router();

  // GET /api/orders : historique des commandes
  r.get('/', async (req, res) => {
    res.json(await store.listOrders(req.user.id));
  });

  // POST /api/orders  { items: [{ productId, qty }] }
  // Le total est recalculé côté serveur à partir des prix du catalogue (jamais ceux envoyés par le client).
  r.post('/', async (req, res) => {
    const input = req.body?.items;
    if (!Array.isArray(input) || input.length === 0)
      throw new HttpError(400, 'Your cart is empty.');

    const products = new Map((await store.listProducts()).map((p) => [p.id, p]));
    const qtyById = new Map();
    for (const { productId, qty } of input) {
      const product = products.get(productId);
      const n = Number(qty);
      if (!product) throw new HttpError(400, `Unknown product: ${productId}.`);
      if (!Number.isInteger(n) || n < 1 || n > 99)
        throw new HttpError(400, `Invalid quantity for ${product.name}.`);
      qtyById.set(productId, (qtyById.get(productId) ?? 0) + n);
    }

    const items = [...qtyById].map(([productId, qty]) => {
      const p = products.get(productId);
      return { productId, name: p.name, unitPrice: p.price, qty };
    });
    const total = Math.round(items.reduce((sum, i) => sum + i.unitPrice * i.qty, 0) * 100) / 100;
    res.status(201).json(await store.createOrder(req.user.id, { items, total }));
  });

  return r;
}
