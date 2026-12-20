import { YEARLY_DISCOUNT } from '../data/catalog.js';

/** Vrai si la période payée est terminée */
export function isExpired(sub) {
  return new Date(sub.nextBilling) < new Date();
}

/** Prix mensuel facturé (réduction annuelle appliquée) */
export function priceOf(plans, planId, billing) {
  const plan = plans.find((p) => p.id === planId);
  return Math.round(
    billing === 'yearly' ? plan.monthlyPrice * (1 - YEARLY_DISCOUNT) : plan.monthlyPrice,
  );
}

/** Montant à régler à l'accueil : un mois, ou douze mois en facturation annuelle */
export function amountDue(plans, planId, billing) {
  return priceOf(plans, planId, billing) * (billing === 'yearly' ? 12 : 1);
}
