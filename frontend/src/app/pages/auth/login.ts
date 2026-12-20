import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Spinner } from '../../shared/ui/spinner';
import { AuthService, TwoFactorChallenge } from '../../core/auth.service';
import { errorMessage } from '../../core/api';

@Component({
  selector: 'app-login',
  imports: [RouterLink, Spinner],
  styleUrl: './auth.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.html',
})
export class Login {
  protected auth = inject(AuthService);
  private router = inject(Router);
  protected readonly error = signal('');
  protected readonly info = signal('');
  protected readonly loading = signal(false);
  /** Connexion en attente du code envoyé par e-mail */
  protected readonly challenge = signal<TwoFactorChallenge | null>(null);

  /** Les valeurs sont lues directement dans les champs : le remplissage automatique du navigateur est ainsi pris en compte */
  protected async submit(email: string, password: string): Promise<void> {
    if (!email.trim() || !password) {
      this.error.set('Enter your email and password.');
      return;
    }
    this.error.set('');
    this.loading.set(true);
    try {
      const pending = await this.auth.login(email.trim(), password); // POST /api/auth/login
      if (pending) {
        this.info.set('');
        this.challenge.set(pending);
        setTimeout(() => document.getElementById('code')?.focus());
        return;
      }
      await this.router.navigateByUrl(this.auth.home()); // interface du rôle (adhérent, coach, accueil)
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  /** Les 6 chiffres saisis (ou collés) : vérification immédiate */
  protected autoSubmit(value: string): void {
    if (/^\d{6}$/.test(value.trim()) && !this.loading()) this.verify(value);
  }

  protected async verify(code: string): Promise<void> {
    const c = this.challenge();
    if (!c) return;
    if (!/^\d{6}$/.test(code.trim())) {
      this.error.set('Enter the 6-digit code from the email.');
      return;
    }
    this.error.set('');
    this.loading.set(true);
    try {
      await this.auth.verifyLogin(c.challenge, code.trim()); // POST /api/auth/login/verify
      await this.router.navigateByUrl(this.auth.home());
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  protected async resend(): Promise<void> {
    const c = this.challenge();
    if (!c) return;
    this.error.set('');
    try {
      await this.auth.resendLoginCode(c.challenge); // POST /api/auth/login/resend
      this.info.set(`A new code was sent to ${c.email}.`);
    } catch (err) {
      this.error.set(errorMessage(err));
    }
  }

  protected back(): void {
    this.challenge.set(null);
    this.error.set('');
    this.info.set('');
  }
}
