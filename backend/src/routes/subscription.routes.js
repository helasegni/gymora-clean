import { Router } from 'express';
import { addDays } from '../utils/dates.js';
import { amountDue, isExpired, priceOf } from '../utils/pricing.js';
import { HttpError } from '../utils/validate.js';

/**
 * /api/subscription : formule de l'adhérent (Basic / Pro / Elite, mensuel ou annuel).
 * Une formule choisie en ligne reste « en attente » : elle n'est activée qu'après le paiement à l'accueil.
 */
export function subscriptionRoutes(store) {
  const r = Router();

  // GET /api/subscription → { planId, billing, nextBilling, price, pending: { planId, billing, since, price } | null }
  r.get('/', async (req, res) => {
    res.json(await view(store, req.user.id));
  });

  // PUT /api/subscription  { planId, billing } : demande de formule, à régler à l'accueil
  r.put('/', async (req, res) => {
    const { planId, billing } = req.body ?? {};
    const plans = await store.listPlans();
    const plan = plans.find((p) => p.id === planId);
    if (!plan) throw new HttpError(400, 'Unknown plan.');
    if (billing !== 'monthly' && billing !== 'yearly')
      throw new HttpError(400, 'Billing must be "monthly" or "yearly".');
    const current = await store.getSubscription(req.user.id);
    if (current && current.planId === planId && current.billing === billing && !isExpired(current))
      throw new HttpError(409, `You are already on the ${plan.name} plan.`);

    await store.requestPlan(req.user.id, { planId, billing });
    const member = await store.getProfile(req.user.id);
    await store.notify(await store.listUserIds(['receptionist']), {
      kind: 'subscription',
      title: 'Plan awaiting payment',
      body: `${member.username} chose the ${plan.name} plan (${billing}). Payment expected at the desk.`,
      link: '/reception/members',
    });
    res.json(await view(store, req.user.id));
  });

  // DELETE /api/subscription/pending : annule la demande en attente
  r.delete('/pending', async (req, res) => {
    await store.clearPendingPlan(req.user.id);
    res.json(await view(store, req.user.id));
  });

  return r;
}

/** Abonnement renvoyé au client, avec les prix calculés */
async function view(store, userId) {
  const plans = await store.listPlans();
  const sub = (await store.getSubscription(userId)) ?? {
    planId: 'basic',
    billing: 'monthly',
    nextBilling: addDays(new Date(), 30).toISOString(),
    pending: null,
  };
  return {
    ...sub,
    price: priceOf(plans, sub.planId, sub.billing),
    expired: isExpired(sub),
    pending: sub.pending
      ? {
          ...sub.pending,
          price: priceOf(plans, sub.pending.planId, sub.pending.billing),
          amountDue: amountDue(plans, sub.pending.planId, sub.pending.billing),
        }
      : null,
  };
}
