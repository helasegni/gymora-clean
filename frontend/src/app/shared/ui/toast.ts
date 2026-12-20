import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';
import { Icon } from '../icon';

export interface Toast {
  id: number;
  text: string;
  kind: 'success' | 'error' | 'info';
}

/**
 * Notifications éphémères partagées par toutes les pages.
 * Usage : `inject(ToastService).success('Saved.')`.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 0;
  private readonly _items = signal<Toast[]>([]);
  readonly items = this._items.asReadonly();

  show(text: string, kind: Toast['kind'] = 'info', durationMs = 3500): void {
    const id = ++this.nextId;
    this._items.update((l) => [...l.slice(-2), { id, text, kind }]); // 3 notifications au maximum
    setTimeout(() => this.dismiss(id), durationMs);
  }
  success(text: string): void {
    this.show(text, 'success');
  }
  error(text: string): void {
    this.show(text, 'error', 5000);
  }
  dismiss(id: number): void {
    this._items.update((l) => l.filter((t) => t.id !== id));
  }
}

/** Zone d'affichage des notifications (placée une seule fois, dans le composant racine) */
@Component({
  selector: 'app-toast-host',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stack" role="status" aria-live="polite">
      @for (t of toasts.items(); track t.id) {
        <div class="toast-item" [class]="t.kind">
          <app-icon
            [name]="t.kind === 'success' ? 'check' : t.kind === 'error' ? 'x' : 'info'"
            [size]="16"
          />
          <span>{{ t.text }}</span>
          <button type="button" aria-label="Dismiss notification" (click)="toasts.dismiss(t.id)">
            <app-icon name="x" [size]="14" />
          </button>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .stack {
        position: fixed;
        bottom: 24px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 300;
        display: flex;
        flex-direction: column;
        gap: 10px;
        width: min(440px, calc(100vw - 32px));
        pointer-events: none;
      }
      .toast-item {
        pointer-events: auto;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 12px 14px 12px 16px;
        background: var(--card);
        border: 1px solid var(--border);
        border-left: 3px solid var(--accent);
        border-radius: 12px;
        box-shadow: 0 14px 40px rgba(0, 0, 0, 0.6);
        font-size: 13px;
        animation: toast-in 0.25s ease-out;
      }
      .toast-item.success {
        border-left-color: var(--success);
      }
      .toast-item.success app-icon {
        color: var(--success);
      }
      .toast-item.error {
        border-left-color: var(--hard);
      }
      .toast-item.error app-icon {
        color: #ff6b6b;
      }
      span {
        flex: 1;
      }
      button {
        background: none;
        border: 0;
        color: var(--muted);
        padding: 4px;
        display: inline-flex;
        border-radius: 6px;
      }
      button:hover {
        color: var(--text);
      }
      @keyframes toast-in {
        from {
          opacity: 0;
          transform: translateY(12px);
        }
      }
    `,
  ],
})
export class ToastHost {
  protected toasts = inject(ToastService);
}
