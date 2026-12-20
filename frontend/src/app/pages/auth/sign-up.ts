import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Spinner } from '../../shared/ui/spinner';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/api';
import { Gender } from '../../core/models';

@Component({
  selector: 'app-sign-up',
  imports: [FormsModule, RouterLink, Spinner],
  styleUrl: './auth.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sign-up.html',
})
export class SignUp {
  private auth = inject(AuthService);
  private router = inject(Router);
  protected readonly username = signal('');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly confirm = signal('');
  protected readonly gender = signal<Gender>('male');
  protected readonly error = signal('');
  protected readonly loading = signal(false);

  protected async submit(): Promise<void> {
    if (!this.username().trim() || !this.email().trim()) {
      this.error.set('Please fill in all fields.');
      return;
    }
    if (this.password().length < 8) {
      this.error.set('The password must contain at least 8 characters.');
      return;
    }
    if (this.password() !== this.confirm()) {
      this.error.set('The passwords do not match.');
      return;
    }
    this.error.set('');
    this.loading.set(true);
    try {
      await this.auth.register({
        // POST /api/auth/register
        username: this.username().trim(),
        email: this.email().trim(),
        gender: this.gender(),
        password: this.password(),
      });
      await this.router.navigateByUrl('/dashboard');
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }
}
