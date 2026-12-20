import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Coach, Session, SessionType, SessionTypeInfo } from './models';
import { fromIso } from './date-utils';
import { API, errorMessage } from './api';

/** Planning de l'adhérent : séances (/api/sessions) et coachs (/api/coaches) */
@Injectable({ providedIn: 'root' })
export class PlanService {
  private http = inject(HttpClient);

  readonly types: SessionTypeInfo[] = [
    {
      id: 'crossfit',
      label: 'CrossFit',
      description: 'Full body · Strength · Endurance',
      color: '#7564f2',
    },
    { id: 'abs', label: 'Abs', description: 'Core · Stability · Posture', color: '#29b3ab' },
    {
      id: 'private-coach',
      label: 'Private Coach',
      description: '1-on-1 · Personalized Training',
      color: '#5475fa',
    },
  ];
  /** Créneaux affichés : de 07:00 à 21:00 (dernière séance d'un jour de semaine) */
  readonly hours = Array.from({ length: 15 }, (_, i) => 7 + i);

  private readonly _coaches = signal<Coach[]>([]);
  private readonly _sessions = signal<Session[]>([]);
  readonly sessions = this._sessions.asReadonly();

  readonly upcoming = computed(() => {
    const now = new Date();
    return [...this._sessions()]
      .filter((s) => this.start(s) >= now)
      .sort((a, b) => this.start(a).getTime() - this.start(b).getTime());
  });

  async load(): Promise<void> {
    const [sessions, coaches] = await Promise.all([
      firstValueFrom(this.http.get<Session[]>(`${API}/sessions`)),
      firstValueFrom(this.http.get<Coach[]>(`${API}/coaches`)),
    ]);
    this._sessions.set(sessions);
    this._coaches.set(coaches);
  }

  /** Fiches coachs seules (interfaces coach et accueil) */
  async loadCoaches(): Promise<void> {
    this._coaches.set(await firstValueFrom(this.http.get<Coach[]>(`${API}/coaches`)));
  }
  /** Remplace une fiche (coach qui modifie son profil) */
  replaceCoach(coach: Coach): void {
    this._coaches.update((l) => l.map((c) => (c.id === coach.id ? coach : c)));
  }

  /** Tous les coachs (GET /api/coaches) */
  readonly coaches = this._coaches.asReadonly();
  coach(id: string | null | undefined): Coach | undefined {
    return id ? this._coaches().find((c) => c.id === id) : undefined;
  }

  /** Créneaux déjà réservés pour un coach entre deux dates (tous adhérents confondus) */
  async coachBusy(
    coachId: string,
    from: string,
    to: string,
  ): Promise<{ date: string; hour: number }[]> {
    return firstValueFrom(
      this.http.get<{ date: string; hour: number }[]>(`${API}/sessions/coach-busy`, {
        params: { coach: coachId, from, to },
      }),
    );
  }

  /** Places maximales par cours collectif (renvoyées par le serveur) */
  readonly capacity = signal<Partial<Record<SessionType, number>>>({ crossfit: 12, abs: 15 });

  /** Inscrits par créneau des cours collectifs entre deux dates (GET /api/sessions/classes) */
  async classOccupancy(
    from: string,
    to: string,
  ): Promise<{ date: string; hour: number; type: SessionType; count: number }[]> {
    const res = await firstValueFrom(
      this.http.get<{
        capacity: Partial<Record<SessionType, number>>;
        slots: { date: string; hour: number; type: SessionType; count: number }[];
      }>(`${API}/sessions/classes`, { params: { from, to } }),
    );
    this.capacity.set(res.capacity);
    return res.slots;
  }

  info(type: SessionType): SessionTypeInfo {
    return this.types.find((t) => t.id === type)!;
  }
  start(s: Pick<Session, 'date' | 'hour'>): Date {
    const d = fromIso(s.date);
    d.setHours(s.hour);
    return d;
  }
  isPast(date: string, hour: number): boolean {
    return this.start({ date, hour }) < new Date();
  }
  sessionAt(date: string, hour: number): Session | undefined {
    return this._sessions().find((s) => s.date === date && s.hour === hour);
  }

  /** Réserve un créneau – renvoie un message d'erreur ou null si OK */
  async book(
    type: SessionType,
    date: string,
    hour: number,
    coachId: string | null = null,
  ): Promise<string | null> {
    // contrôles immédiats côté client (le serveur refait les mêmes vérifications)
    if (this.isPast(date, hour)) return 'This slot is in the past.';
    if (this.sessionAt(date, hour)) return 'This slot is already booked.';
    if (type === 'private-coach' && !coachId) return 'Choose a coach first.';
    try {
      const created = await firstValueFrom(
        this.http.post<Session>(`${API}/sessions`, {
          type,
          date,
          hour,
          ...(type === 'private-coach' ? { coachId } : {}),
        }),
      );
      this._sessions.update((l) => [...l, created]);
      return null;
    } catch (err) {
      return errorMessage(err);
    }
  }

  async cancel(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${API}/sessions/${id}`));
    this._sessions.update((l) => l.filter((s) => s.id !== id));
  }
}
