import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Spinner } from '../../shared/ui/spinner';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/api';

/** Page ouverte depuis le lien reçu par e-mail : /reset-password?token=… */
@Component({
  selector: 'app-reset-password',
  imports: [FormsModule, RouterLink, Spinner],
  styleUrl: './auth.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reset-password.html',
})
export class ResetPassword implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);
  /** Jeton lu dans l'adresse (?token=…) */
  readonly token = input('');
  protected readonly state = signal<'checking' | 'ready' | 'invalid'>('checking');
  protected readonly password = signal('');
  protected readonly confirm = signal('');
  protected readonly error = signal('');
  protected readonly loading = signal(false);

  async ngOnInit(): Promise<void> {
    if (!this.token()) {
      this.state.set('invalid');
      return;
    }
    try {
      await this.auth.verifyResetToken(this.token());
      this.state.set('ready');
    } catch {
      this.state.set('invalid');
    }
  }

  protected async submit(): Promise<void> {
    if (this.password().length < 8) {
      this.error.set('The password must contain at least 8 characters.');
      return;
    }
    if (this.password() !== this.confirm()) {
      this.error.set('The two passwords don’t match.');
      return;
    }
    this.error.set('');
    this.loading.set(true);
    try {
      await this.auth.resetPassword(this.token(), this.password());
      await this.router.navigate(['/login']);
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }
}
