import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/icon';
import { PlanService } from '../../core/plan.service';
import { UserService } from '../../core/user.service';
import { CalendarService } from '../../core/calendar.service';
import { CoachPicker } from './coach-picker';
import { Session, SessionType } from '../../core/models';
import { errorMessage } from '../../core/api';
import {
  DAY_LABELS,
  addDays,
  hourLabel,
  sameDay,
  startOfMonth,
  startOfWeek,
  toIso,
} from '../../core/date-utils';
import { Letters } from '../../shared/ui/letters';

@Component({
  selector: 'app-my-plan',
  imports: [Letters, DatePipe, RouterLink, Icon, CoachPicker],
  templateUrl: './my-plan.html',
  styleUrl: './my-plan.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyPlan implements OnInit {
  protected plan = inject(PlanService);
  protected user = inject(UserService);
  protected calendar = inject(CalendarService);
  protected readonly dayLabels = DAY_LABELS;
  protected readonly hourLabel = hourLabel;

  protected readonly view = signal<'week' | 'month'>('week');
  protected readonly cursor = signal(new Date()); // semaine / mois affiché
  protected readonly booking = signal<SessionType | null>(null); // type sélectionné pour réserver
  protected readonly message = signal<{ text: string; ok: boolean } | null>(null);

  // ----- séances privées : choix du coach
  /** ?coach=c3 (depuis la page Coaches) : ouvre directement la réservation avec ce coach */
  readonly coach = input<string | undefined>();
  protected readonly team = this.plan.coaches;
  /** Coach choisi : celui de l'URL, sinon le coach préféré, sinon le premier de l'équipe */
  protected readonly selectedCoach = linkedSignal<string | null>(
    () => this.coach() ?? this.user.profile().preferredCoachId ?? this.team()[0]?.id ?? null,
  );
  /** Créneaux déjà pris par le coach choisi (« date|heure ») pour la semaine affichée */
  private readonly coachBusy = signal(new Set<string>());
  private busyRequest = 0;
  /** Cours collectifs : inscrits par créneau (« date|heure ») pour le type en cours de réservation */
  private readonly classCounts = signal(new Map<string, number>());
  private classRequest = 0;
  private readonly classReload = signal(0);

  protected readonly weekStart = computed(() => startOfWeek(this.cursor()));
  protected readonly days = computed(() =>
    Array.from({ length: 7 }, (_, i) => {
      const d = addDays(this.weekStart(), i);
      const iso = toIso(d);
      return { date: d, iso, today: sameDay(d, new Date()), hours: this.calendar.hoursOn(iso) };
    }),
  );

  /** Cellules du mois (lundi → dimanche, 6 semaines max) */
  protected readonly monthCells = computed(() => {
    const first = startOfMonth(this.cursor());
    const start = startOfWeek(first);
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = addDays(start, i);
      if (i >= 35 && d.getMonth() !== first.getMonth()) break;
      cells.push({
        date: d,
        iso: toIso(d),
        inMonth: d.getMonth() === first.getMonth(),
        today: sameDay(d, new Date()),
        hours: this.calendar.hoursOn(toIso(d)),
      });
    }
    return cells;
  });

  constructor() {
    // Charge les créneaux occupés du coach quand le coach ou la semaine change (GET /api/sessions/coach-busy)
    effect(() => {
      const coachId = this.booking() === 'private-coach' ? this.selectedCoach() : null;
      const from = toIso(this.weekStart());
      const to = toIso(addDays(this.weekStart(), 6));
      const req = ++this.busyRequest;
      if (!coachId) {
        this.coachBusy.set(new Set());
        return;
      }
      this.plan
        .coachBusy(coachId, from, to)
        .then((slots) => {
          if (req === this.busyRequest)
            this.coachBusy.set(new Set(slots.map((b) => `${b.date}|${b.hour}`)));
        })
        .catch(() => undefined); // indicatif : le serveur refuse de toute façon un créneau déjà pris
    });
    // Cours collectifs (CrossFit, Abs) : places déjà prises dans la semaine affichée
    effect(() => {
      const type = this.booking();
      this.classReload();
      const from = toIso(this.weekStart());
      const to = toIso(addDays(this.weekStart(), 6));
      const req = ++this.classRequest;
      if (type !== 'crossfit' && type !== 'abs') {
        this.classCounts.set(new Map());
        return;
      }
      this.plan
        .classOccupancy(from, to)
        .then((slots) => {
          if (req !== this.classRequest) return;
          this.classCounts.set(
            new Map(
              slots.filter((c) => c.type === type).map((c) => [`${c.date}|${c.hour}`, c.count]),
            ),
          );
        })
        .catch(() => undefined); // indicatif : le serveur refuse de toute façon un cours complet
    });
  }

  ngOnInit(): void {
    if (this.coach()) this.startBooking('private-coach');
  }

  /** Créneau en dehors des horaires de la salle (dimanche après-midi, jour férié, fermeture) */
  protected isClosed(iso: string, hour: number): boolean {
    return !this.calendar.isOpenSlot(iso, hour);
  }
  protected isCoachBusy(iso: string, hour: number): boolean {
    return this.booking() === 'private-coach' && this.coachBusy().has(`${iso}|${hour}`);
  }
  /** Capacité du cours en cours de réservation (null : séance privée ou aucune réservation) */
  protected classCapacity(): number | null {
    const type = this.booking();
    return type ? (this.plan.capacity()[type] ?? null) : null;
  }
  /** Places restantes dans le cours collectif à ce créneau */
  protected spotsLeft(iso: string, hour: number): number | null {
    const cap = this.classCapacity();
    return cap == null ? null : Math.max(0, cap - (this.classCounts().get(`${iso}|${hour}`) ?? 0));
  }
  protected isFull(iso: string, hour: number): boolean {
    return this.spotsLeft(iso, hour) === 0;
  }
  protected coachName(s: Session): string | null {
    return this.plan.coach(s.coachId)?.name ?? null;
  }
  /** Mobile : le choix du coach est sous le calendrier, on le fait défiler à l'écran */
  protected showPicker(): void {
    const picker = document.getElementById('coach-picker');
    picker?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    picker?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
  }
  protected selectedCoachName(): string {
    return this.plan.coach(this.selectedCoach())?.name ?? '';
  }

  protected shift(dir: -1 | 1): void {
    const c = this.cursor();
    this.cursor.set(
      this.view() === 'week'
        ? addDays(c, 7 * dir)
        : new Date(c.getFullYear(), c.getMonth() + dir, 1),
    );
  }
  protected today(): void {
    this.cursor.set(new Date());
  }

  protected sessionAt(iso: string, hour: number): Session | undefined {
    return this.plan.sessionAt(iso, hour);
  }
  protected sessionsOn(iso: string): Session[] {
    return this.plan
      .sessions()
      .filter((s) => s.date === iso)
      .sort((a, b) => a.hour - b.hour);
  }

  protected pickType(t: SessionType): void {
    if (this.booking() === t) {
      this.booking.set(null);
      this.message.set(null);
      return;
    }
    this.startBooking(t);
  }
  /** Passe en mode réservation et affiche une semaine qui a encore des créneaux libres */
  private startBooking(t: SessionType): void {
    this.booking.set(t);
    this.message.set(null);
    this.view.set('week');
    // si plus aucun créneau libre cette semaine (ex. dimanche soir), on ouvre la semaine suivante
    const now = new Date();
    const lastSlot = addDays(startOfWeek(now), 6);
    lastSlot.setHours(this.plan.hours.at(-1)!);
    this.cursor.set(lastSlot < now ? addDays(now, 7) : now);
  }
  protected async clickSlot(iso: string, hour: number): Promise<void> {
    const type = this.booking();
    if (!type) {
      this.flash('Select a session type on the right first.', false);
      return;
    }
    if (this.isClosed(iso, hour)) {
      const h = this.calendar.hoursOn(iso);
      this.flash(
        h.closed
          ? `The gym is closed that day${h.name ? ` (${h.name})` : ''}.`
          : `The gym is open ${this.calendar.label(h)} that day.`,
        false,
      );
      return;
    }
    if (this.isFull(iso, hour)) {
      this.flash(`This ${this.plan.info(type).label} class is full. Pick another time.`, false);
      return;
    }
    if (this.isCoachBusy(iso, hour)) {
      this.flash(`Coach ${this.selectedCoachName()} is not available at that time.`, false);
      return;
    }
    const coachId = type === 'private-coach' ? this.selectedCoach() : null;
    const err = await this.plan.book(type, iso, hour, coachId); // POST /api/sessions
    const label =
      type === 'private-coach'
        ? `Private session with Coach ${this.selectedCoachName()}`
        : this.plan.info(type).label;
    this.flash(err ?? `${label} booked for ${iso} at ${hourLabel(hour)}.`, !err);
    if (!err) this.booking.set(null);
    else if (type !== 'private-coach') this.classReload.update((n) => n + 1); // places à jour
  }
  protected async cancel(s: Session): Promise<void> {
    try {
      await this.plan.cancel(s.id); // DELETE /api/sessions/:id
      this.flash('Session cancelled.', true);
    } catch (err) {
      this.flash(errorMessage(err), false);
    }
  }
  private flash(text: string, ok: boolean): void {
    this.message.set({ text, ok });
    setTimeout(() => this.message.set(null), 3500);
  }
  protected start(s: Session): Date {
    return this.plan.start(s);
  }
}
