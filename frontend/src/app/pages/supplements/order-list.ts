import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Icon } from '../../shared/icon';
import { EmptyState } from '../../shared/ui/empty-state';
import { OrderService } from '../../core/order.service';
import { Order } from '../../core/models';

/**
 * « My orders » : commandes à retirer à l'accueil de la salle.
 * Statut « Preparing » puis « Ready for pickup », code de retrait, montant à régler sur place.
 */
@Component({
  selector: 'app-order-list',
  imports: [DatePipe, Icon, EmptyState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './order-list.html',
  styleUrl: './order-list.css',
})
export class OrderList {
  protected orders = inject(OrderService);
  protected readonly limit = signal(3);
  protected readonly visible = computed(() => this.orders.orders().slice(0, this.limit()));

  protected summary(o: Order): string {
    return o.items.map((i) => `${i.qty}× ${i.name}`).join(', ');
  }
}
