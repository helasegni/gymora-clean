import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Spinner } from '../../shared/ui/spinner';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/api';

@Component({
  selector: 'app-forgot-password',
  imports: [FormsModule, RouterLink, Spinner],
  styleUrl: './auth.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './forgot-password.html',
})
export class ForgotPassword {
  private auth = inject(AuthService);
  protected readonly email = signal('');
  protected readonly sent = signal<string | null>(null);
  protected readonly error = signal('');
  protected readonly loading = signal(false);

  protected async submit(): Promise<void> {
    if (!this.email().trim()) {
      this.error.set('Enter your email address.');
      return;
    }
    this.error.set('');
    this.loading.set(true);
    try {
      this.sent.set(await this.auth.forgotPassword(this.email().trim())); // POST /api/auth/forgot-password
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }
}
