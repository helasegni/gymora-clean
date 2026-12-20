import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon, IconName } from '../icon';

/**
 * Message affiché quand une liste est vide (aucun résultat, panier vide…).
 * Le contenu projeté (<ng-content>) sert à ajouter un bouton d'action.
 */
@Component({
  selector: 'app-empty-state',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="ic"><app-icon [name]="icon()" [size]="26" /></span>
    <b>{{ title() }}</b>
    @if (text()) {
      <p>{{ text() }}</p>
    }
    <ng-content />
  `,
  styles: [
    `
      :host {
        grid-column: 1 / -1;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        text-align: center;
        padding: 36px 20px;
        border: 1px dashed var(--border);
        border-radius: var(--radius);
        animation: fade-up 0.3s ease-out;
      }
      .ic {
        width: 54px;
        height: 54px;
        border-radius: 50%;
        display: grid;
        place-items: center;
        color: var(--accent);
        background: rgba(242, 87, 45, 0.1);
        margin-bottom: 4px;
      }
      b {
        font-size: 14px;
      }
      p {
        color: var(--muted);
        font-size: 12px;
        max-width: 360px;
      }
    `,
  ],
})
export class EmptyState {
  readonly icon = input<IconName>('info');
  readonly title = input.required<string>();
  readonly text = input('');
}
