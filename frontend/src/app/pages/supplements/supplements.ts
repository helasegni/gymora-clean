import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Icon } from '../../shared/icon';
import { Spinner } from '../../shared/ui/spinner';
import { EmptyState } from '../../shared/ui/empty-state';
import { OrderList } from './order-list';
import { Product, ProductCategory } from '../../core/models';
import { CATEGORIES, CartService, ShopService } from '../../core/shop.service';
import { errorMessage } from '../../core/api';

type Sort = 'popular' | 'price-asc' | 'price-desc' | 'rating';

@Component({
  selector: 'app-supplements',
  imports: [Icon, Spinner, EmptyState, OrderList],
  templateUrl: './supplements.html',
  styleUrl: './supplements.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Supplements {
  protected cart = inject(CartService);
  private shop = inject(ShopService);
  protected readonly categories = CATEGORIES;
  protected readonly category = signal<ProductCategory | 'featured'>('featured');
  protected readonly sort = signal<Sort>('popular');
  protected readonly justAdded = signal<string | null>(null);
  /** Message après validation du panier */
  protected readonly orderMsg = signal<{ text: string; ok: boolean } | null>(null);
  protected readonly checkingOut = signal(false);

  protected readonly title = computed(() =>
    this.category() === 'featured'
      ? 'Featured Products'
      : CATEGORIES.find((c) => c.id === this.category())!.label,
  );

  protected readonly products = computed(() => {
    const c = this.category();
    const list = this.shop
      .products()
      .filter((p) => (c === 'featured' ? p.featured : p.category === c));
    const s = this.sort();
    return [...list].sort((a, b) =>
      s === 'price-asc'
        ? a.price - b.price
        : s === 'price-desc'
          ? b.price - a.price
          : s === 'rating'
            ? b.rating - a.rating
            : b.reviews - a.reviews,
    );
  });

  protected readonly trust = [
    { icon: 'shield', title: 'High Quality Ingredients', text: 'Trusted brands. Real results.' },
    // pas de livraison : les adhérents retirent et paient leurs compléments à la salle
    { icon: 'pin', title: 'Click & Collect', text: 'Ready at the gym reception' },
    { icon: 'card', title: 'Pay at the Gym', text: 'Cash or card when you pick up' },
    { icon: 'headset', title: 'Dedicated Support', text: 'Your goals, our priority.' },
  ] as const;

  protected pick(c: ProductCategory): void {
    this.category.set(this.category() === c ? 'featured' : c);
  }
  protected onSort(v: string): void {
    this.sort.set(v as Sort);
  }
  protected add(p: Product): void {
    this.cart.add(p);
    this.justAdded.set(p.id);
    this.orderMsg.set(null);
    setTimeout(() => this.justAdded.set(null), 1200);
  }
  protected async checkout(): Promise<void> {
    this.checkingOut.set(true);
    try {
      const order = await this.cart.checkout(); // POST /api/orders
      this.orderMsg.set({
        text: `Order #${order.id} placed! We're preparing it. Pickup code ${order.pickupCode}, pay ${order.total} DT at the reception.`,
        ok: true,
      });
    } catch (err) {
      this.orderMsg.set({ text: errorMessage(err), ok: false });
    } finally {
      this.checkingOut.set(false);
    }
  }
  protected stars(r: number): number[] {
    return [1, 2, 3, 4, 5].filter((n) => n <= Math.round(r));
  }
}
