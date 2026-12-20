import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Billing, PlanId, PlanInfo, Subscription } from './models';
import { API } from './api';

/** Formules (GET /api/plans) et abonnement de l'adhérent (/api/subscription) */
@Injectable({ providedIn: 'root' })
export class SubscriptionService {
  private http = inject(HttpClient);

  readonly premiumReasons = [
    {
      icon: 'target',
      title: 'Personalized Plans',
      text: 'Get workout and nutrition plans made for your goals.',
    },
    {
      icon: 'chart',
      title: 'Track Progress',
      text: 'See your improvements with detailed analytics.',
    },
    {
      icon: 'user',
      title: 'Expert Guidance',
      text: 'Access certified coaches and professional advice.',
    },
    {
      icon: 'lock',
      title: 'Exclusive Content',
      text: 'Unlock premium workouts, articles and more.',
    },
  ] as const;

  private readonly _plans = signal<PlanInfo[]>([]);
  readonly plans = this._plans.asReadonly();
  /** Réduction annuelle affichée sur le sélecteur (« Save 20% ») */
  readonly yearlyDiscount = signal(0);

  private readonly state = signal<Subscription>({
    planId: 'basic',
    billing: 'monthly',
    nextBilling: new Date().toISOString(),
    price: 0,
    expired: false,
    pending: null,
  });
  readonly planId = computed(() => this.state().planId);
  /** Formule choisie en ligne, en attente de paiement à l'accueil */
  readonly pending = computed(() => this.state().pending);
  readonly pendingPlan = computed(() => {
    const p = this.state().pending;
    return p ? this._plans().find((x) => x.id === p.planId) : undefined;
  });
  readonly expired = computed(() => this.state().expired);
  readonly billing = computed(() => this.state().billing);
  readonly current = computed(
    () => this._plans().find((p) => p.id === this.state().planId) ?? this._plans()[0],
  );
  readonly nextBilling = computed(() => new Date(this.state().nextBilling));
  readonly daysLeft = computed(() =>
    Math.max(0, Math.ceil((this.nextBilling().getTime() - Date.now()) / 86_400_000)),
  );
  /** Progression de la période de facturation en cours (30 ou 365 jours) */
  readonly progress = computed(() => {
    const period = this.billing() === 'yearly' ? 365 : 30;
    return Math.min(100, Math.max(0, ((period - this.daysLeft()) / period) * 100));
  });

  async load(): Promise<void> {
    const [catalog, sub] = await Promise.all([
      firstValueFrom(this.http.get<{ yearlyDiscount: number; plans: PlanInfo[] }>(`${API}/plans`)),
      firstValueFrom(this.http.get<Subscription>(`${API}/subscription`)),
    ]);
    this._plans.set(catalog.plans);
    this.yearlyDiscount.set(catalog.yearlyDiscount);
    this.state.set(sub);
  }

  /** Catalogue des formules seul (interface accueil) */
  async loadPlans(): Promise<void> {
    const catalog = await firstValueFrom(
      this.http.get<{ yearlyDiscount: number; plans: PlanInfo[] }>(`${API}/plans`),
    );
    this._plans.set(catalog.plans);
    this.yearlyDiscount.set(catalog.yearlyDiscount);
  }

  /** Montant réglé à l'accueil : un mois, ou douze mois en annuel */
  amountDue(plan: PlanInfo, billing: Billing): number {
    return this.price(plan, billing) * (billing === 'yearly' ? 12 : 1);
  }

  /** Prix mensuel affiché (réduction appliquée en facturation annuelle) */
  price(plan: PlanInfo, billing: Billing): number {
    return Math.round(
      billing === 'yearly' ? plan.monthlyPrice * (1 - this.yearlyDiscount()) : plan.monthlyPrice,
    );
  }

  /** Demande une formule : elle sera activée après paiement à l'accueil */
  async choose(planId: PlanId, billing: Billing): Promise<void> {
    this.state.set(
      await firstValueFrom(this.http.put<Subscription>(`${API}/subscription`, { planId, billing })),
    );
  }

  /** Annule la demande en attente */
  async cancelPending(): Promise<void> {
    this.state.set(
      await firstValueFrom(this.http.delete<Subscription>(`${API}/subscription/pending`)),
    );
  }
}
