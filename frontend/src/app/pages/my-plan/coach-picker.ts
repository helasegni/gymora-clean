import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/icon';
import { Coach } from '../../core/models';

/** Choix du coach d'une séance privée (My Plan) : le coach préféré est marqué d'une étoile */
@Component({
  selector: 'app-coach-picker',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pick" role="radiogroup" aria-label="Choose your coach">
      @for (c of coaches(); track c.id) {
        <button
          type="button"
          role="radio"
          [attr.aria-checked]="selected() === c.id"
          [class.on]="selected() === c.id"
          (click)="selected.set(c.id)"
        >
          <img [src]="c.photo" alt="" width="44" height="50" />
          <span>{{ c.name }}</span>
          @if (preferredId() === c.id) {
            <app-icon class="star" name="star" [size]="11" aria-label="Your coach" />
          }
        </button>
      }
    </div>
    <a class="link" routerLink="/coaches">See coach profiles</a>
  `,
  styles: [
    `
      :host {
        display: grid;
        gap: 8px;
        padding: 12px;
        border-radius: 14px;
        border: 1px solid var(--border);
        background: var(--card);
        animation: fade-up 0.25s ease-out;
      }
      .pick {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 8px;
      }
      button {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        padding: 6px 4px;
        border-radius: 10px;
        border: 1px solid var(--border);
        background: var(--bg);
        color: var(--text);
        font-size: 11px;
      }
      button:hover {
        border-color: var(--coach);
      }
      button.on {
        border-color: var(--coach);
        background: color-mix(in srgb, var(--coach) 22%, var(--bg));
      }
      img {
        width: 44px;
        height: 50px;
        border-radius: 8px;
        object-fit: cover;
        object-position: top;
      }
      .star {
        position: absolute;
        top: 4px;
        right: 4px;
        color: var(--accent);
      }
    `,
  ],
})
export class CoachPicker {
  readonly coaches = input.required<Coach[]>();
  readonly preferredId = input<string | null>(null);
  /** Coach sélectionné (liaison bidirectionnelle [(selected)]) */
  readonly selected = model<string | null>(null);
}
