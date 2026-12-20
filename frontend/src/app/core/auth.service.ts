import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Gender, Role, UserProfile } from './models';
import { API } from './api';
import { load, save } from './storage';
import { CartService } from './shop.service';
import { NotificationService } from './notification.service';

const TOKEN_KEY = 'gymora.token';
const ROLE_KEY = 'gymora.role';

/** Page d'accueil de chaque type de compte */
const HOME: Record<Role, string> = {
  member: '/dashboard',
  coach: '/coach',
  receptionist: '/reception',
};

interface AuthResponse {
  token: string;
  profile: UserProfile;
}
/** Connexion en deux étapes : un code a été envoyé par e-mail */
export interface TwoFactorChallenge {
  twoFactor: true;
  challenge: string;
  /** Adresse masquée (« sa***@gmail.com ») */
  email: string;
}

/** Authentification via l'API Node.js (jeton JWT conservé dans le localStorage) */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private cart = inject(CartService);
  private notifications = inject(NotificationService);

  private readonly _token = signal<string | null>(load<string | null>(TOKEN_KEY, null));
  readonly token = this._token.asReadonly();
  readonly loggedIn = computed(() => !!this._token());
  /** Type de compte connecté (adhérent, coach, accueil) */
  private readonly _role = signal<Role>(load<Role>(ROLE_KEY, 'member'));
  readonly role = this._role.asReadonly();
  readonly home = computed(() => HOME[this._role()]);
  /** Message affiché sur la page de connexion (ex. session expirée) */
  readonly notice = signal<string | null>(null);

  /**
   * Étape 1 : e-mail et mot de passe. Renvoie null si la connexion est faite,
   * ou le challenge à compléter avec le code reçu par e-mail (vérification en deux étapes).
   */
  async login(email: string, password: string): Promise<TwoFactorChallenge | null> {
    const res = await firstValueFrom(
      this.http.post<AuthResponse | TwoFactorChallenge>(`${API}/auth/login`, { email, password }),
    );
    if ('twoFactor' in res) return res;
    this.setToken(res.token, res.profile.role);
    return null;
  }

  /** Étape 2 : code à 6 chiffres reçu par e-mail */
  async verifyLogin(challenge: string, code: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<AuthResponse>(`${API}/auth/login/verify`, { challenge, code }),
    );
    this.setToken(res.token, res.profile.role);
  }
  async resendLoginCode(challenge: string): Promise<void> {
    await firstValueFrom(this.http.post(`${API}/auth/login/resend`, { challenge }));
  }

  // ----- activation / désactivation de la vérification en deux étapes (Settings)
  setupTwoFactor() {
    return firstValueFrom(
      this.http.post<{ challenge: string; email: string }>(`${API}/auth/2fa/setup`, {}),
    );
  }
  enableTwoFactor(challenge: string, code: string) {
    return firstValueFrom(
      this.http.post<UserProfile>(`${API}/auth/2fa/enable`, { challenge, code }),
    );
  }
  disableTwoFactor(password: string) {
    return firstValueFrom(this.http.post<UserProfile>(`${API}/auth/2fa/disable`, { password }));
  }

  async register(data: {
    username: string;
    email: string;
    gender: Gender;
    password: string;
  }): Promise<void> {
    const res = await firstValueFrom(this.http.post<AuthResponse>(`${API}/auth/register`, data));
    this.setToken(res.token, res.profile.role);
  }

  async forgotPassword(email: string): Promise<string> {
    const res = await firstValueFrom(
      this.http.post<{ message: string }>(`${API}/auth/forgot-password`, { email }),
    );
    return res.message;
  }

  /** Vérifie qu'un lien de réinitialisation est encore valable (rejette sinon) */
  async verifyResetToken(token: string): Promise<void> {
    await firstValueFrom(this.http.post(`${API}/auth/reset-password/verify`, { token }));
  }

  /** Nouveau mot de passe à partir du lien reçu par e-mail ; message affiché ensuite sur Log in */
  async resetPassword(token: string, password: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{ message: string }>(`${API}/auth/reset-password`, { token, password }),
    );
    this.notice.set(res.message);
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await firstValueFrom(this.http.put(`${API}/auth/password`, { currentPassword, newPassword }));
  }

  /** Révoque tous les jetons côté serveur, puis déconnecte ce navigateur */
  async logoutEverywhere(): Promise<void> {
    await firstValueFrom(this.http.post(`${API}/auth/logout-all`, {}));
    this.logout('You have been logged out from all devices.');
  }

  /** Supprime définitivement le compte adhérent (mot de passe requis), puis déconnecte */
  async deleteAccount(password: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${API}/profile`, { body: { password } }));
    this.logout('Your account has been deleted. We hope to see you again soon!');
  }

  logout(notice: string | null = null): void {
    this.clearSession();
    this.notice.set(notice);
    this.router.navigateByUrl('/login');
  }

  /** Supprime le jeton et le panier local, sans navigation */
  clearSession(): void {
    this.setToken(null);
    this.cart.clear();
    this.notifications.stop();
  }

  private setToken(token: string | null, role: Role = 'member'): void {
    this._token.set(token);
    this._role.set(role);
    save(TOKEN_KEY, token);
    save(ROLE_KEY, role);
    if (token) this.notice.set(null);
  }
}

/** Pages Login / Sign Up / Forgot Password : redirige vers l'accueil du compte si déjà connecté */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.loggedIn() ? inject(Router).parseUrl(auth.home()) : true;
};

/** Réserve une partie du site à un type de compte ; les autres sont renvoyés vers leur propre interface */
export function roleGuard(role: Role): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    if (!auth.loggedIn()) return router.parseUrl('/login');
    return auth.role() === role ? true : router.parseUrl(auth.home());
  };
}
