import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Order } from './models';
import { API } from './api';

/** Une commande prête depuis plus de 3 jours ne génère plus de notification */
const NOTIFY_FOR_MS = 3 * 24 * 3600_000;

/**
 * Commandes de compléments (GET /api/orders).
 * Pas de livraison : la commande est préparée puis retirée et payée à l'accueil de la salle.
 * Le statut est recalculé chaque minute : « Preparing » devient « Ready for pickup » sans recharger la page.
 */
@Injectable({ providedIn: 'root' })
export class OrderService {
  private http = inject(HttpClient);
  private readonly _orders = signal<Order[]>([]);
  /** Heure courante, rafraîchie toutes les 30 s */
  private readonly now = signal(Date.now());

  constructor() {
    setInterval(() => this.now.set(Date.now()), 30_000);
  }

  /** Commandes avec leur statut à jour (la plus récente d'abord) */
  readonly orders = computed<Order[]>(() =>
    this._orders().map((o) => ({
      ...o,
      status: o.collectedAt
        ? 'collected'
        : Date.parse(o.readyAt) <= this.now()
          ? 'ready'
          : 'preparing',
    })),
  );
  /** Commandes prêtes récemment (notifications de la barre de navigation) */
  readonly recentlyReady = computed(() =>
    this.orders().filter(
      (o) => o.status === 'ready' && this.now() - Date.parse(o.readyAt) < NOTIFY_FOR_MS,
    ),
  );

  async load(): Promise<void> {
    this._orders.set(await firstValueFrom(this.http.get<Order[]>(`${API}/orders`)));
  }

  /** Ajoute la commande qui vient d'être passée */
  add(order: Order): void {
    this._orders.update((l) => [order, ...l]);
  }
}
