import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Icon } from '../../shared/icon';

/** Page 404 : adresse inconnue */
@Component({
  selector: 'app-not-found',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="nf">
      <img src="images/logo-mark.webp" alt="" width="64" height="64" />
      <span class="code" aria-hidden="true">404</span>
      <h1>Page not found</h1>
      <p>
        The page <code>{{ url }}</code> doesn't exist or has been moved.
      </p>
      <div class="row">
        <a class="btn btn-primary" routerLink="/dashboard"
          ><app-icon name="home" [size]="16" /> Back to dashboard</a
        >
        <a class="btn btn-ghost" routerLink="/help">Help center</a>
      </div>
    </main>
  `,
  styles: [
    `
      .nf {
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 12px;
        padding: 24px;
        text-align: center;
        animation: fade-up 0.4s ease-out;
        background:
          radial-gradient(700px 400px at 50% 0%, rgba(242, 87, 45, 0.18), transparent 60%),
          var(--bg);
      }
      img {
        object-fit: contain;
      }
      .code {
        font-size: clamp(72px, 18vw, 140px);
        font-weight: 800;
        line-height: 1;
        color: var(--accent);
        text-shadow: 0 12px 50px rgba(242, 87, 45, 0.45);
      }
      h1 {
        font-size: 24px;
      }
      p {
        color: var(--muted);
        max-width: 420px;
      }
      code {
        color: var(--text);
        background: var(--card);
        padding: 2px 6px;
        border-radius: 6px;
        overflow-wrap: anywhere;
      }
      .row {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        justify-content: center;
        margin-top: 10px;
      }
    `,
  ],
})
export class NotFound {
  protected readonly url = inject(Router).url;
}
