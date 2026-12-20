import { ORDER_READY_MINUTES } from '../data/catalog.js';

/**
 * Retrait des commandes à la salle (pas de livraison) : la commande est « preparing »,
 * puis « ready » à l'accueil après un délai de préparation simulé. Le paiement se fait au retrait.
 */
export function pickupInfo(id, createdAt, now = new Date(), minutes = ORDER_READY_MINUTES) {
  const readyAt = new Date(new Date(createdAt).getTime() + minutes * 60_000);
  return {
    status: readyAt <= now ? 'ready' : 'preparing',
    readyAt: readyAt.toISOString(),
    pickupCode: `GYM-${String(id).padStart(4, '0')}`,
  };
}

/** Statut complet : « collected » une fois la commande payée et retirée à l'accueil */
export function orderStatus(id, createdAt, collectedAt) {
  const info = pickupInfo(id, createdAt);
  return collectedAt
    ? { ...info, status: 'collected', collectedAt }
    : { ...info, collectedAt: null };
}
