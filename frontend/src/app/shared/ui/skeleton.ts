import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Bloc « squelette » animé affiché à la place d'un contenu pas encore chargé */
@Component({
  selector: 'app-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[style.width]': 'width()',
    '[style.height]': 'height()',
    '[style.border-radius]': 'radius()',
  },
  template: '',
  styles: [
    `
      :host {
        display: block;
        background: linear-gradient(90deg, #0f1b2b 25%, #17263a 50%, #0f1b2b 75%);
        background-size: 200% 100%;
        animation: shimmer 1.3s ease-in-out infinite;
      }
      @keyframes shimmer {
        from {
          background-position: 200% 0;
        }
        to {
          background-position: -200% 0;
        }
      }
    `,
  ],
})
export class Skeleton {
  readonly width = input('100%');
  readonly height = input('16px');
  readonly radius = input('8px');
}
