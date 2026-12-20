import { toSubscription } from '../mappers.js';

/** Abonnements et formules en attente de paiement */
export function subscriptionsRepository({ get, run }) {
  return {
    async getSubscription(userId) {
      const s = get('SELECT * FROM subscriptions WHERE user_id = ?', userId);
      return s ? toSubscription(s) : null;
    },

    /** Active une formule (inscription, paiement enregistré à l'accueil) : la demande en attente est soldée */
    async setSubscription(userId, { planId, billing, nextBilling }) {
      run(
        `INSERT INTO subscriptions (user_id, plan_id, billing, next_billing) VALUES (?, ?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET plan_id = excluded.plan_id, billing = excluded.billing, next_billing = excluded.next_billing,
             pending_plan_id = NULL, pending_billing = NULL, pending_since = NULL`,
        userId,
        planId,
        billing,
        nextBilling,
      );
    },

    /** Formule demandée en ligne : elle reste « en attente » jusqu'au paiement à l'accueil */
    async requestPlan(userId, { planId, billing }) {
      const since = new Date().toISOString();
      run(
        `INSERT INTO subscriptions (user_id, plan_id, billing, next_billing, pending_plan_id, pending_billing, pending_since)
           VALUES (?, 'basic', 'monthly', ?, ?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET pending_plan_id = excluded.pending_plan_id,
             pending_billing = excluded.pending_billing, pending_since = excluded.pending_since`,
        userId,
        since,
        planId,
        billing,
        since,
      );
    },

    async clearPendingPlan(userId) {
      run(
        'UPDATE subscriptions SET pending_plan_id = NULL, pending_billing = NULL, pending_since = NULL WHERE user_id = ?',
        userId,
      );
    },
  };
}
