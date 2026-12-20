import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Texte animé lettre par lettre (titres de page) : les lettres arrivent en cascade,
 * puis ondulent au survol du titre. Les lecteurs d'écran lisent le texte entier.
 * Animations définies dans styles.css (section « lettres »).
 */
@Component({
  selector: 'app-letters',
  template: `<span class="sr-only">{{ text() }}</span
    ><span aria-hidden="true">
      @for (w of words(); track $index) {
        <span class="w">
          @for (c of w.chars; track $index) {
            <span class="c" [style.--i]="w.start + $index">{{ c }}</span>
          }
        </span>
        @if (!$last) {
          {{ ' ' }}
        }
      }
    </span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Letters {
  readonly text = input.required<string>();

  /** Mots (insécables) et index de leur première lettre, pour le décalage de chaque lettre */
  protected readonly words = computed(() => {
    let start = 0;
    return this.text()
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => {
        const chars = Array.from(w); // garde les emojis entiers
        const word = { chars, start };
        start += chars.length + 1;
        return word;
      });
  });
}
