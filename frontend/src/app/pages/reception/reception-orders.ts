import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { Icon } from '../../shared/icon';
import { Skeleton } from '../../shared/ui/skeleton';
import { ToastService } from '../../shared/ui/toast';
import { ReceptionService } from '../../core/staff.service';
import { OrderStatus, StaffOrder } from '../../core/models';
import { errorMessage } from '../../core/api';
import { Letters } from '../../shared/ui/letters';

type Tab = 'ready' | 'preparing' | 'collected' | 'all';

/** Commandes de compléments : recherche par code de retrait, encaissement et remise à l'adhérent */
@Component({
  selector: 'app-reception-orders',
  imports: [Letters, DatePipe, Icon, Skeleton],
  styleUrls: ['../staff.css', './reception-orders.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reception-orders.html',
})
export class ReceptionOrders implements OnInit {
  private api = inject(ReceptionService);
  private toasts = inject(ToastService);
  protected readonly orders = signal<StaffOrder[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal<number | null>(null);
  protected readonly query = signal('');
  protected readonly tab = signal<Tab>('ready');
  protected readonly tabs: { id: Tab; label: string }[] = [
    { id: 'ready', label: 'Ready' },
    { id: 'preparing', label: 'Preparing' },
    { id: 'collected', label: 'Collected' },
    { id: 'all', label: 'All' },
  ];

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    return this.orders().filter((o) => {
      // une recherche porte sur toutes les commandes, quel que soit l'onglet
      if (q)
        return (
          o.pickupCode.toLowerCase().includes(q) ||
          (digits && String(o.id) === String(Number(digits))) ||
          o.member.name.toLowerCase().includes(q)
        );
      return this.tab() === 'all' || o.status === this.tab();
    });
  });

  async ngOnInit(): Promise<void> {
    try {
      this.orders.set(await this.api.orders());
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  protected count(t: Tab): number {
    return t === 'all' ? this.orders().length : this.orders().filter((o) => o.status === t).length;
  }
  protected statusLabel(s: OrderStatus): string {
    return s === 'ready' ? 'Ready' : s === 'preparing' ? 'Preparing' : 'Collected';
  }
  protected summary(o: StaffOrder): string {
    return o.items.map((i) => `${i.qty}× ${i.name}`).join(', ');
  }

  protected async collect(o: StaffOrder): Promise<void> {
    this.busy.set(o.id);
    try {
      const updated = await this.api.collect(o.id);
      this.orders.update((l) => l.map((x) => (x.id === o.id ? updated : x)));
      this.toasts.success(`${o.pickupCode}: ${o.total} DT received, order handed over.`);
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.busy.set(null);
    }
  }
}
