import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { BgVideo } from '../shared/ui/bg-video';

/** Messages de motivation qui défilent sous le titre */
const QUOTES = [
  'Discipline today. Results tomorrow.',
  'Small steps create big results.',
  'Your only competition is who you were yesterday.',
  'Sweat now, shine later.',
];

/**
 * Gabarit des pages publiques (Login, Sign Up, Forgot Password) :
 * panneau de marque animé à gauche, formulaire à droite.
 */
@Component({
  selector: 'app-auth-layout',
  imports: [RouterOutlet, BgVideo],
  templateUrl: './auth-layout.html',
  styleUrl: './auth-layout.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthLayout {
  /** Titre découpé en mots pour une apparition en cascade ; « strongest » est mis en avant */
  protected readonly words = ['Consistency', 'builds', 'the', 'strongest', 'you.'];
  protected readonly quotes = QUOTES;
  protected readonly quote = signal(0);
  /** Atouts de la salle, avec des icônes Boxicons (Unsplash) */
  protected readonly perks: { image: string; title: string; text: string }[] = [
    { image: 'images/perks/hours-icon.webp', title: 'Open 7 days', text: 'Mon–Sat 07:00–22:00' },
    {
      image: 'images/perks/coaches-icon.webp',
      title: '4 expert coaches',
      text: 'Private 1-on-1 sessions',
    },
    {
      image: 'images/perks/exercises-icon.webp',
      title: '36 exercises',
      text: 'Guided, step by step',
    },
  ];

  constructor() {
    const timer = setInterval(() => this.quote.update((i) => (i + 1) % QUOTES.length), 4500);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
