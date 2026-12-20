import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { DayHours, GymDay, Hours } from './models';
import { API } from './api';
import { addDays, fromIso, hourLabel, toIso } from './date-utils';

/** Horaires par défaut (remplacés par ceux de l'API au chargement) */
const DEFAULT_HOURS = { weekday: { open: 7, close: 22 }, sunday: { open: 7, close: 15 } };

/**
 * Horaires d'ouverture de la salle et jours particuliers (GET /api/calendar) :
 * lundi → samedi 07:00 – 22:00, dimanche 07:00 – 15:00,
 * jours fériés 07:00 – 20:00, Aïds et fermetures annoncées : fermé.
 */
@Injectable({ providedIn: 'root' })
export class CalendarService {
  private http = inject(HttpClient);
  private readonly opening = signal<{ weekday: Hours; sunday: Hours }>(DEFAULT_HOURS);
  readonly holidayHours = signal<Hours>({ open: 7, close: 20 });
  private readonly _days = signal<GymDay[]>([]);
  readonly days = this._days.asReadonly();
  private readonly byDate = computed(() => new Map(this._days().map((d) => [d.date, d])));
  /** Heure courante (rafraîchie chaque minute) pour « ouvert maintenant » */
  private readonly now = signal(new Date());

  constructor() {
    setInterval(() => this.now.set(new Date()), 60_000);
  }

  /** Créneaux d'une heure affichés dans les calendriers : de 07:00 à 21:00 */
  readonly hours = Array.from({ length: 15 }, (_, i) => 7 + i);
  readonly weekdayHours = computed(() => this.opening().weekday);
  readonly sundayHours = computed(() => this.opening().sunday);

  async load(): Promise<void> {
    const res = await firstValueFrom(
      this.http.get<{
        openingHours: { weekday: Hours; sunday: Hours };
        holidayHours: Hours;
        days: GymDay[];
      }>(`${API}/calendar`),
    );
    this.opening.set(res.openingHours);
    this.holidayHours.set(res.holidayHours);
    this._days.set(res.days);
  }

  /** Met à jour la liste après une modification de l'accueil */
  setDays(days: GymDay[]): void {
    this._days.set(days);
  }

  /** Horaires effectifs d'une date YYYY-MM-DD */
  hoursOn(iso: string): DayHours {
    const day = this.byDate().get(iso);
    if (!day) {
      const h = fromIso(iso).getDay() === 0 ? this.opening().sunday : this.opening().weekday;
      return { date: iso, ...h, closed: false, kind: 'regular', name: '', note: '' };
    }
    const closed = day.openHour == null || day.closeHour == null;
    return {
      date: iso,
      open: closed ? null : day.openHour,
      close: closed ? null : day.closeHour,
      closed,
      kind: day.kind,
      name: day.name,
      note: day.note,
    };
  }

  /** Vrai si une séance d'une heure commençant à `hour` tient dans les horaires de la journée */
  isOpenSlot(iso: string, hour: number): boolean {
    const h = this.hoursOn(iso);
    return !h.closed && hour >= h.open! && hour + 1 <= h.close!;
  }

  /** « 07:00 – 22:00 » ou « Closed » */
  label(h: DayHours): string {
    return h.closed ? 'Closed' : `${hourLabel(h.open!)} – ${hourLabel(h.close!)}`;
  }

  /** État actuel de la salle (« Open now · closes at 22:00 ») */
  readonly status = computed(() => {
    const now = this.now();
    const today = this.hoursOn(toIso(now));
    const hour = now.getHours() + now.getMinutes() / 60;
    if (!today.closed && hour >= today.open! && hour < today.close!)
      return { open: true, text: `Open now · closes at ${hourLabel(today.close!)}`, today };
    // prochaine ouverture (aujourd'hui plus tard, sinon les jours suivants)
    if (!today.closed && hour < today.open!)
      return { open: false, text: `Closed · opens at ${hourLabel(today.open!)}`, today };
    for (let i = 1; i <= 14; i++) {
      const h = this.hoursOn(toIso(addDays(now, i)));
      if (!h.closed) {
        const when =
          i === 1 ? 'tomorrow' : fromIso(h.date).toLocaleDateString('en-GB', { weekday: 'long' });
        return { open: false, text: `Closed · opens ${when} at ${hourLabel(h.open!)}`, today };
      }
    }
    return { open: false, text: 'Closed', today };
  });

  /** Jours particuliers à venir (aujourd'hui compris) */
  upcoming(days = 60): GymDay[] {
    const from = toIso(this.now());
    const to = toIso(addDays(this.now(), days));
    return this._days().filter((d) => d.date >= from && d.date <= to);
  }
}
