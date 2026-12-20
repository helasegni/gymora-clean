import { ChangeDetectionStrategy, Component, afterNextRender, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { LoadingBar } from './components/loading-bar/loading-bar';
import { ToastHost } from './shared/ui/toast';
import { MotionService } from './core/motion.service';

/** Composant racine : page courante + éléments globaux (barre de chargement, notifications) */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, LoadingBar, ToastHost],
  template: `
    <app-loading-bar />
    <router-outlet />
    <app-toast-host />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  // applique dès le démarrage la préférence d'animations (<html data-motion>)
  private readonly motion = inject(MotionService);

  constructor() {
    afterNextRender(() => {
      document.addEventListener('pointerdown', (e) => this.ripple(e), { passive: true });
      document.addEventListener('pointermove', (e) => this.spotlight(e), { passive: true });
    });
  }

  /** Onde qui part du point de clic sur les boutons */
  private ripple(e: PointerEvent): void {
    if (this.motion.reduced()) return;
    const btn = (e.target as Element | null)?.closest<HTMLElement>('.btn:not(:disabled)');
    if (!btn) return;
    const box = btn.getBoundingClientRect();
    const size = Math.max(box.width, box.height) * 2.2;
    const wave = document.createElement('span');
    wave.className = 'ripple';
    wave.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - box.left - size / 2}px;top:${e.clientY - box.top - size / 2}px`;
    wave.addEventListener('animationend', () => wave.remove(), { once: true });
    btn.append(wave);
  }

  /** Halo orange qui suit le pointeur sur les cartes (variables --mx / --my lues par le CSS) */
  private frame = 0;
  private spotlight(e: PointerEvent): void {
    if (this.frame || e.pointerType !== 'mouse') return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      const card = (e.target as Element | null)?.closest<HTMLElement>('.card');
      if (!card) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - box.left}px`);
      card.style.setProperty('--my', `${e.clientY - box.top}px`);
    });
  }
}
