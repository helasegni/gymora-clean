import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { CartItem, Order, Product, ProductCategory } from './models';
import { API } from './api';
import { load, save } from './storage';
import { OrderService } from './order.service';

export const CATEGORIES: {
  id: ProductCategory;
  label: string;
  icon: 'jar' | 'bolt' | 'target' | 'dumbbell' | 'chart' | 'heart' | 'cart';
}[] = [
  { id: 'proteins', label: 'Proteins', icon: 'jar' },
  { id: 'creatine', label: 'Creatine', icon: 'bolt' },
  { id: 'vitamins', label: 'Vitamins & Wellness', icon: 'heart' },
  { id: 'amino-acids', label: 'Amino Acids', icon: 'target' },
  { id: 'weight-management', label: 'Weight Management', icon: 'chart' },
  { id: 'snacks', label: 'Snacks', icon: 'cart' },
];

const CART_KEY = 'gymora.cart';

/** Catalogue de compléments : GET /api/products */
@Injectable({ providedIn: 'root' })
export class ShopService {
  private http = inject(HttpClient);
  private readonly _products = signal<Product[]>([]);
  readonly products = this._products.asReadonly();

  async load(): Promise<void> {
    this._products.set(await firstValueFrom(this.http.get<Product[]>(`${API}/products`)));
  }
}

/**
 * Panier : conservé dans le navigateur (localStorage) jusqu'à la commande,
 * puis envoyé à l'API (POST /api/orders) qui recalcule le total.
 */
@Injectable({ providedIn: 'root' })
export class CartService {
  private http = inject(HttpClient);
  private shop = inject(ShopService);
  private orders = inject(OrderService);
  /** Contenu brut : identifiants de produits + quantités */
  private readonly lines = signal<{ id: string; qty: number }[]>(load(CART_KEY, []));

  readonly items = computed<CartItem[]>(() => {
    const byId = new Map(this.shop.products().map((p) => [p.id, p]));
    return this.lines()
      .map((l) => ({ product: byId.get(l.id)!, qty: l.qty }))
      .filter((i) => !!i.product);
  });
  readonly count = computed(() => this.items().reduce((n, i) => n + i.qty, 0));
  readonly total = computed(() => this.items().reduce((n, i) => n + i.qty * i.product.price, 0));

  add(product: Product): void {
    this.lines.update((l) =>
      l.some((x) => x.id === product.id)
        ? l.map((x) => (x.id === product.id ? { ...x, qty: x.qty + 1 } : x))
        : [...l, { id: product.id, qty: 1 }],
    );
    this.persist();
  }
  setQty(id: string, qty: number): void {
    this.lines.update((l) =>
      qty <= 0 ? l.filter((x) => x.id !== id) : l.map((x) => (x.id === id ? { ...x, qty } : x)),
    );
    this.persist();
  }
  remove(id: string): void {
    this.setQty(id, 0);
  }
  clear(): void {
    this.lines.set([]);
    this.persist();
  }

  /** Valide la commande auprès de l'API (retrait et paiement à la salle) puis vide le panier */
  async checkout(): Promise<Order> {
    const items = this.items().map((i) => ({ productId: i.product.id, qty: i.qty }));
    const order = await firstValueFrom(this.http.post<Order>(`${API}/orders`, { items }));
    this.orders.add(order);
    this.clear();
    return order;
  }

  private persist(): void {
    save(CART_KEY, this.lines());
  }
}
