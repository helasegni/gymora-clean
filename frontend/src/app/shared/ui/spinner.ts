import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Indicateur de chargement circulaire (boutons, sections en attente de l'API) */
@Component({
  selector: 'app-spinner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'progressbar', '[attr.aria-label]': 'label()', '[style.--s.px]': 'size()' },
  template: '',
  styles: [
    `
      :host {
        display: inline-block;
        width: var(--s);
        height: var(--s);
        flex-shrink: 0;
        border-radius: 50%;
        border: 2px solid currentColor;
        border-right-color: transparent;
        opacity: 0.9;
        animation: spin 0.7s linear infinite;
      }
      @keyframes spin {
        to {
          transform: rotate(360deg);
        }
      }
    `,
  ],
})
export class Spinner {
  readonly size = input(16);
  readonly label = input('Loading');
}
