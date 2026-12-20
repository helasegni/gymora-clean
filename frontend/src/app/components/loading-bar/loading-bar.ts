import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
} from '@angular/router';
import { filter, map } from 'rxjs';

/**
 * Barre de progression en haut de l'écran pendant une navigation :
 * téléchargement d'une page chargée à la demande (lazy loading) et données du resolver.
 */
@Component({
  selector: 'app-loading-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (loading()) {
    <div class="bar" role="progressbar" aria-label="Loading page"></div>
  }`,
  styles: [
    `
      .bar {
        position: fixed;
        top: 0;
        left: 0;
        height: 3px;
        z-index: 400;
        background: var(--accent);
        box-shadow: 0 0 10px rgba(242, 87, 45, 0.7);
        animation: grow 1.6s cubic-bezier(0.1, 0.7, 0.3, 1) forwards;
      }
      @keyframes grow {
        from {
          width: 0;
        }
        to {
          width: 85%;
        }
      }
    `,
  ],
})
export class LoadingBar {
  protected readonly loading = toSignal(
    inject(Router).events.pipe(
      filter(
        (e) =>
          e instanceof NavigationStart ||
          e instanceof NavigationEnd ||
          e instanceof NavigationCancel ||
          e instanceof NavigationError,
      ),
      map((e) => e instanceof NavigationStart),
    ),
    { initialValue: false },
  );
}
