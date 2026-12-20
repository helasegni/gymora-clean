import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Icon } from '../icon';

/**
 * Boîte de dialogue accessible et réutilisable :
 *  - role="dialog" + aria-modal, titre annoncé par les lecteurs d'écran ;
 *  - fermeture par Échap, clic sur le fond ou bouton ×;
 *  - le focus entre dans la boîte, y reste (Tab / Maj+Tab) puis revient à l'élément d'origine.
 */
@Component({
  selector: 'app-modal',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <!-- Clic sur le fond = raccourci souris ; au clavier, Échap et le bouton × ferment la boîte -->
    <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
    <div class="modal-bg" (click)="closed.emit()">
      <div
        #box
        class="modal"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="label()"
        tabindex="-1"
        (click)="$event.stopPropagation()"
        (keydown.tab)="trap($event, false)"
        (keydown.shift.tab)="trap($event, true)"
      >
        <button class="modal-x" type="button" aria-label="Close" (click)="closed.emit()">
          <app-icon name="x" />
        </button>
        <ng-content />
      </div>
    </div>
  `,
})
export class Modal implements AfterViewInit, OnDestroy {
  readonly label = input.required<string>();
  readonly closed = output<void>();

  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');
  private readonly opener = inject(ElementRef).nativeElement.ownerDocument
    .activeElement as HTMLElement | null;

  ngAfterViewInit(): void {
    document.body.style.overflow = 'hidden'; // bloque le défilement de la page derrière
    this.box().nativeElement.focus();
  }
  ngOnDestroy(): void {
    document.body.style.overflow = '';
    this.opener?.focus?.();
  }

  /** Garde le focus clavier à l'intérieur de la boîte de dialogue */
  protected trap(e: Event, backwards: boolean): void {
    const items = this.box().nativeElement.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    if (!items.length) return;
    const first = items[0],
      last = items[items.length - 1];
    const active = document.activeElement;
    if (backwards && (active === first || active === this.box().nativeElement)) {
      e.preventDefault();
      last.focus();
    } else if (!backwards && active === last) {
      e.preventDefault();
      first.focus();
    }
  }
}
