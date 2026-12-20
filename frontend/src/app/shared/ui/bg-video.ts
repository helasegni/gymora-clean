import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MotionService } from '../../core/motion.service';

/** Vidéo d'ambiance de la salle (public/videos). Remplacer ces fichiers suffit pour changer de vidéo. */
const SOURCES = [
  { src: 'videos/gymora-loop.webm', type: 'video/webm' },
  { src: 'videos/gymora-loop.mp4', type: 'video/mp4' },
] as const;

/**
 * Vidéo de fond en boucle, muette et décorative.
 * L'image d'aperçu s'affiche d'abord ; la vidéo apparaît en fondu dès qu'elle peut être lue.
 * Pas de vidéo (image fixe seulement) si les animations sont coupées (réglage Animations ou système),
 * si l'utilisateur limite ses données,
 * ou sur petit écran. Lecture en pause quand elle sort de l'écran.
 */
@Component({
  selector: 'app-bg-video',
  template: `
    @if (enabled()) {
      <video
        #video
        [class.on]="ready()"
        muted
        loop
        playsinline
        disablepictureinpicture
        preload="auto"
        tabindex="-1"
        (canplay)="ready.set(true); sync()"
      >
        @for (s of sources; track s.src) {
          <source [src]="s.src" [type]="s.type" />
        }
      </video>
    }
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
      background: url('/videos/gymora-loop-poster.webp') center / cover no-repeat;
    }
    video {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      opacity: 0;
      transition: opacity 1.2s ease;
    }
    video.on {
      opacity: 1;
    }
    /* voile optionnel défini par le parent : --shade: linear-gradient(...) */
    :host::after {
      content: '';
      position: absolute;
      inset: 0;
      background: var(--shade, none);
    }
  `,
  host: { 'aria-hidden': 'true' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BgVideo {
  protected readonly sources = SOURCES;
  protected readonly enabled = signal(false);
  protected readonly ready = signal(false);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private visible = false;
  private readonly motion = inject(MotionService);

  constructor() {
    const host = inject(ElementRef<HTMLElement>).nativeElement;
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const calm = this.motion.reduced();
      const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
        ?.saveData;
      if (calm || saveData || !matchMedia('(min-width: 700px)').matches) return;
      this.enabled.set(true);

      // lecture seulement quand le bloc est visible à l'écran
      const observer = new IntersectionObserver(([entry]) => {
        this.visible = entry.isIntersecting;
        this.sync();
      });
      observer.observe(host);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  /** Lance ou met en pause la vidéo selon sa visibilité */
  protected sync(): void {
    const el = this.video()?.nativeElement;
    if (!el) return;
    el.muted = true; // requis par les navigateurs pour la lecture automatique
    if (this.visible) el.play().catch(() => undefined);
    else el.pause();
  }
}
