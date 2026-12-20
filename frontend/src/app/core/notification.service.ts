import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { AppNotification } from './models';
import { API } from './api';

/**
 * Notifications in-app (GET /api/notifications) : fermetures et jours fériés, abonnement activé,
 * séance annulée par un coach, réponse de l'accueil… Rafraîchies chaque minute.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private http = inject(HttpClient);
  private readonly _items = signal<AppNotification[]>([]);
  readonly items = this._items.asReadonly();
  readonly unread = signal(0);
  private timer: ReturnType<typeof setInterval> | null = null;

  async load(): Promise<void> {
    const res = await firstValueFrom(
      this.http.get<{ items: AppNotification[]; unread: number }>(`${API}/notifications`),
    );
    this._items.set(res.items);
    this.unread.set(res.unread);
    this.timer ??= setInterval(() => this.load().catch(() => undefined), 60_000);
  }

  /** Arrête le rafraîchissement (déconnexion) */
  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this._items.set([]);
    this.unread.set(0);
  }

  async markAllRead(): Promise<void> {
    if (!this.unread()) return;
    // le badge disparaît tout de suite ; les éléments restent surlignés jusqu'au prochain rafraîchissement
    this.unread.set(0);
    await firstValueFrom(this.http.post(`${API}/notifications/read`, {}));
  }
}
