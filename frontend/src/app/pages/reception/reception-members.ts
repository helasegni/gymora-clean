import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Icon } from '../../shared/icon';
import { Modal } from '../../shared/ui/modal';
import { Spinner } from '../../shared/ui/spinner';
import { Skeleton } from '../../shared/ui/skeleton';
import { ToastService } from '../../shared/ui/toast';
import { NewMember, ReceptionService } from '../../core/staff.service';
import { SubscriptionService } from '../../core/subscription.service';
import { Billing, Member, PlanId } from '../../core/models';
import { errorMessage } from '../../core/api';
import { Letters } from '../../shared/ui/letters';

type Filter = 'all' | 'pending' | 'expiring' | 'expired';
const SOON_MS = 7 * 86_400_000;

/**
 * Adhérents et abonnements : paiement reçu à l'accueil (active la formule demandée ou renouvelle),
 * refus d'une demande, inscription d'un adhérent au comptoir.
 */
@Component({
  selector: 'app-reception-members',
  imports: [Letters, DatePipe, FormsModule, Icon, Modal, Spinner, Skeleton],
  styleUrls: ['../staff.css', './reception-members.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reception-members.html',
})
export class ReceptionMembers implements OnInit {
  private api = inject(ReceptionService);
  private toasts = inject(ToastService);
  protected subs = inject(SubscriptionService);

  /** ?filter=pending (depuis le tableau de bord) */
  readonly filter = input<Filter | undefined>();
  protected readonly view = linkedSignal<Filter>(() => this.filter() ?? 'all');
  protected readonly filters: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'pending', label: 'Awaiting payment' },
    { id: 'expiring', label: 'Expiring' },
    { id: 'expired', label: 'Expired' },
  ];

  protected readonly members = signal<Member[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly query = signal('');
  protected readonly selected = signal<Member | null>(null);
  /** Étape de confirmation de la suppression du compte */
  protected readonly confirmDelete = signal(false);
  protected readonly payPlan = signal<PlanId>('basic');
  protected readonly payBilling = signal<Billing>('monthly');

  protected readonly counts = computed(() => {
    const l = this.members();
    return {
      all: l.length,
      pending: l.filter((m) => m.subscription?.pending).length,
      expiring: l.filter((m) => this.isExpiring(m)).length,
      expired: l.filter((m) => m.subscription?.expired).length,
    };
  });
  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.members().filter((m) => {
      const match =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.phone.replace(/\s/g, '').includes(q.replace(/\s/g, ''));
      const v = this.view();
      const keep =
        v === 'all' ||
        (v === 'pending' && !!m.subscription?.pending) ||
        (v === 'expiring' && this.isExpiring(m)) ||
        (v === 'expired' && !!m.subscription?.expired);
      return match && keep;
    });
  });
  protected readonly due = computed(() => {
    const plan = this.subs.plans().find((p) => p.id === this.payPlan());
    return plan ? this.subs.amountDue(plan, this.payBilling()) : 0;
  });

  // ----- inscription
  protected readonly creating = signal(false);
  protected readonly created = signal<{ member: Member; tempPassword: string } | null>(null);
  protected readonly formError = signal('');
  protected draft: NewMember = this.emptyDraft();

  async ngOnInit(): Promise<void> {
    try {
      const [members] = await Promise.all([this.api.members(), this.subs.loadPlans()]);
      this.members.set(members);
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  protected planName(id: PlanId | undefined): string {
    return this.subs.plans().find((p) => p.id === id)?.name ?? '–';
  }
  protected isExpiring(m: Member): boolean {
    const s = m.subscription;
    return !!s && !s.expired && Date.parse(s.nextBilling) - Date.now() < SOON_MS;
  }
  protected draftDue(): number {
    const plan = this.subs.plans().find((p) => p.id === this.draft.planId);
    return plan ? this.subs.amountDue(plan, this.draft.billing) : 0;
  }

  protected open(m: Member): void {
    this.payPlan.set(m.subscription?.planId ?? 'basic');
    this.payBilling.set(m.subscription?.billing ?? 'monthly');
    this.confirmDelete.set(false);
    this.selected.set(m);
  }
  private replace(m: Member): void {
    this.members.update((l) => l.map((x) => (x.id === m.id ? m : x)));
    this.selected.set(m);
  }

  /** Paiement reçu : POST /api/reception/members/:id/payment */
  protected async pay(m: Member, planId: PlanId, billing: Billing): Promise<void> {
    this.busy.set(true);
    try {
      const res = await this.api.recordPayment(m.id, planId, billing);
      this.replace(res.member);
      this.toasts.success(
        `${res.paid} DT received. ${m.name} is on the ${this.planName(planId)} plan; they have been notified.`,
      );
      this.selected.set(null);
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
  /** DELETE /api/reception/members/:id */
  protected async remove(m: Member): Promise<void> {
    this.busy.set(true);
    try {
      await this.api.deleteMember(m.id);
      this.members.update((l) => l.filter((x) => x.id !== m.id));
      this.selected.set(null);
      this.toasts.success(`${m.name}'s account has been deleted.`);
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
  protected async reject(m: Member): Promise<void> {
    this.busy.set(true);
    try {
      this.replace(await this.api.rejectPending(m.id));
      this.toasts.success('Request removed.');
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  protected openNew(): void {
    this.draft = this.emptyDraft();
    this.created.set(null);
    this.formError.set('');
    this.creating.set(true);
  }
  protected closeNew(): void {
    this.creating.set(false);
    this.created.set(null);
  }
  protected async register(): Promise<void> {
    this.formError.set('');
    this.busy.set(true);
    try {
      const res = await this.api.register(this.draft);
      this.members.update((l) => [...l, res.member].sort((a, b) => a.name.localeCompare(b.name)));
      this.created.set(res);
    } catch (err) {
      this.formError.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
  private emptyDraft(): NewMember {
    return {
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      gender: 'male',
      planId: 'basic',
      billing: 'monthly',
    };
  }
}
