import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Icon } from '../../shared/icon';
import { Spinner } from '../../shared/ui/spinner';
import { ToastService } from '../../shared/ui/toast';
import { Billing, PlanId } from '../../core/models';
import { SubscriptionService } from '../../core/subscription.service';
import { errorMessage } from '../../core/api';
import { Letters } from '../../shared/ui/letters';

@Component({
  selector: 'app-subscription',
  imports: [Letters, DatePipe, Icon, Spinner],
  templateUrl: './subscription.html',
  styleUrl: './subscription.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Subscription {
  protected sub = inject(SubscriptionService);
  protected readonly billing = signal<Billing>('monthly');
  private toasts = inject(ToastService);
  /** Formule en cours d'enregistrement (affiche un spinner sur son bouton) */
  protected readonly pending = signal<PlanId | null>(null);

  protected readonly savePct = computed(() => Math.round(this.sub.yearlyDiscount() * 100));

  /** Formule demandée et en attente de paiement pour la période affichée */
  protected isAwaiting(id: PlanId): boolean {
    const p = this.sub.pending();
    return !!p && p.planId === id && p.billing === this.billing();
  }

  /** Demande de formule (PUT /api/subscription) : activée après paiement à l'accueil */
  protected async choose(id: PlanId): Promise<void> {
    this.pending.set(id);
    try {
      await this.sub.choose(id, this.billing());
      const plan = this.sub.plans().find((p) => p.id === id)!;
      this.toasts.success(
        `Request saved: pay ${this.sub.pending()!.amountDue} DT at the reception to activate the ${plan.name} plan.`,
      );
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.pending.set(null);
    }
  }

  protected readonly cancelling = signal(false);
  protected async cancelRequest(): Promise<void> {
    this.cancelling.set(true);
    try {
      await this.sub.cancelPending(); // DELETE /api/subscription/pending
      this.toasts.success('Your plan request was cancelled.');
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.cancelling.set(false);
    }
  }
}
