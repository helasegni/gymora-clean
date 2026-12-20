import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Navbar } from '../components/navbar/navbar';
import { Sidebar } from '../components/sidebar/sidebar';
import { Footer } from '../components/footer/footer';

/** Gabarit commun des espaces connectés (adhérent, coach, accueil) : fond photo, en-tête, menu latéral, contenu, pied de page */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, Navbar, Sidebar, Footer],
  template: `
    <div class="app-bg" aria-hidden="true"></div>
    <a class="skip-link" href="#main" (click)="skip($event)">Skip to main content</a>
    <app-navbar [menuOpen]="sidebarOpen()" (menuToggle)="sidebarOpen.set(!sidebarOpen())" />
    <div class="layout">
      <app-sidebar [open]="sidebarOpen()" (closed)="sidebarOpen.set(false)" />
      <main id="main" class="content" tabindex="-1"><router-outlet /></main>
    </div>
    <app-footer />
  `,
  styles: [
    `
      .layout {
        display: flex;
        min-height: calc(100vh - var(--navbar-h) - 64px);
      }
      .content {
        flex: 1;
        min-width: 0;
        padding: 32px 36px;
        outline: 0;
      }
      @media (max-width: 900px) {
        .content {
          padding: 20px 16px;
        }
      }
    `,
  ],
  host: { '(document:keydown.escape)': 'sidebarOpen.set(false)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Shell {
  protected readonly sidebarOpen = signal(false);

  /** Lien d'évitement : place le focus clavier directement sur le contenu de la page */
  protected skip(e: Event): void {
    e.preventDefault();
    document.getElementById('main')?.focus();
  }
}
