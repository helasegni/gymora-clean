import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { UserProfile } from './models';
import { API } from './api';

const EMPTY_PROFILE: UserProfile = {
  username: '',
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  gender: 'male',
  birthDate: '',
  avatarUrl: '',
  weightKg: 0,
  heightCm: 0,
  bodyFatPct: 0,
  muscleMassPct: 0,
  addresses: [],
  prefs: { workoutReminders: false, planUpdates: false, promotions: false, newsletter: false },
  twoFactor: false,
  preferredCoachId: null,
  role: 'member',
  coachId: null,
};

/** Profil de l'adhérent connecté : GET / PUT /api/profile */
@Injectable({ providedIn: 'root' })
export class UserService {
  private http = inject(HttpClient);
  private readonly _profile = signal<UserProfile>(EMPTY_PROFILE);
  readonly profile = this._profile.asReadonly();

  readonly bmi = computed(() => {
    const p = this._profile();
    const m = p.heightCm / 100;
    return m > 0 ? Math.round((p.weightKg / (m * m)) * 10) / 10 : 0;
  });
  readonly fatMassKg = computed(
    () => Math.round((this._profile().weightKg * this._profile().bodyFatPct) / 10) / 10,
  );
  readonly leanMassKg = computed(
    () => Math.round((this._profile().weightKg - this.fatMassKg()) * 10) / 10,
  );
  readonly initial = computed(() => (this._profile().username || '?').charAt(0).toUpperCase());

  async load(): Promise<void> {
    this._profile.set(await firstValueFrom(this.http.get<UserProfile>(`${API}/profile`)));
  }

  /** Choisit (ou retire, avec null) le coach préféré */
  async setPreferredCoach(coachId: string | null): Promise<void> {
    await this.update({ preferredCoachId: coachId });
  }

  /** Remplace le profil local par celui renvoyé par le serveur (ex. après activation de la 2FA) */
  apply(profile: UserProfile): void {
    this._profile.set(profile);
  }

  /** Envoie les champs modifiés ; le serveur valide et renvoie le profil complet */
  async update(patch: Partial<UserProfile>): Promise<void> {
    this._profile.set(await firstValueFrom(this.http.put<UserProfile>(`${API}/profile`, patch)));
  }
}
