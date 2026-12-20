import { Injectable, computed, effect, signal } from '@angular/core';
import { load, save } from './storage';

/** Animations : réglage du système (par défaut), toujours actives ou désactivées */
export type MotionPref = 'system' | 'on' | 'off';

export const MOTION_OPTIONS: { id: MotionPref; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'on', label: 'On' },
  { id: 'off', label: 'Off' },
];

const KEY = 'gymora.motion';

/**
 * Préférence d'animations, propre à l'appareil (localStorage).
 * Elle est posée sur <html data-motion="…"> : styles.css désactive les animations
 * pour « off », et pour « system » quand le système demande de les réduire.
 */
@Injectable({ providedIn: 'root' })
export class MotionService {
  readonly pref = signal<MotionPref>(
    MOTION_OPTIONS.some((o) => o.id === load<string>(KEY, 'system'))
      ? load<MotionPref>(KEY, 'system')
      : 'system',
  );
  private readonly media = matchMedia('(prefers-reduced-motion: reduce)');
  /** Le système (Windows, macOS…) demande de réduire les animations */
  readonly systemReduced = signal(this.media.matches);
  /** Les animations sont coupées sur ce poste */
  readonly reduced = computed(
    () => this.pref() === 'off' || (this.pref() === 'system' && this.systemReduced()),
  );

  constructor() {
    this.media.addEventListener('change', (e) => this.systemReduced.set(e.matches));
    effect(() => {
      document.documentElement.dataset['motion'] = this.pref();
      save(KEY, this.pref());
    });
  }

  set(pref: MotionPref): void {
    this.pref.set(pref);
  }
}
