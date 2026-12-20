import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Icon } from '../../shared/icon';
import { Modal } from '../../shared/ui/modal';
import { Spinner } from '../../shared/ui/spinner';
import { ToastService } from '../../shared/ui/toast';
import { CoachService } from '../../core/staff.service';
import { CalendarService } from '../../core/calendar.service';
import { PlanService } from '../../core/plan.service';
import { UserService } from '../../core/user.service';
import { Attendance, CoachBlock, CoachSession } from '../../core/models';
import { errorMessage } from '../../core/api';
import {
  DAY_LABELS,
  addDays,
  fromIso,
  hourLabel,
  sameDay,
  startOfWeek,
  toIso,
} from '../../core/date-utils';
import { Letters } from '../../shared/ui/letters';

/**
 * Planning du coach : séances privées réservées par les adhérents (avec leur nom),
 * pointage présent / absent, annulation (l'adhérent est prévenu) et créneaux d'indisponibilité.
 */
@Component({
  selector: 'app-coach-schedule',
  imports: [Letters, DatePipe, FormsModule, Icon, Modal, Spinner],
  styleUrls: ['../staff.css', './coach-schedule.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './coach-schedule.html',
})
export class CoachSchedule {
  private api = inject(CoachService);
  private toasts = inject(ToastService);
  private plan = inject(PlanService);
  protected calendar = inject(CalendarService);
  protected user = inject(UserService);
  protected readonly dayLabels = DAY_LABELS;
  protected readonly hourLabel = hourLabel;
  protected readonly today = new Date();
  protected readonly todayIso = toIso(this.today);

  protected readonly cursor = signal(new Date());
  protected readonly weekStart = computed(() => startOfWeek(this.cursor()));
  protected readonly days = computed(() =>
    Array.from({ length: 7 }, (_, i) => {
      const d = addDays(this.weekStart(), i);
      const iso = toIso(d);
      return { date: d, iso, today: sameDay(d, new Date()), hours: this.calendar.hoursOn(iso) };
    }),
  );

  protected readonly sessions = signal<CoachSession[]>([]);
  protected readonly blocks = signal<CoachBlock[]>([]);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly open = signal<CoachSession | null>(null);
  protected reason = '';
  protected offDate = toIso(new Date());
  protected offFrom = 12;
  protected offTo = 14;

  protected readonly todaySessions = computed(() =>
    this.sessions().filter((s) => s.date === this.todayIso),
  );
  protected readonly memberCount = computed(
    () => new Set(this.sessions().map((s) => s.member.id)).size,
  );
  protected readonly attendanceRate = computed(() => {
    const marked = this.sessions().filter((s) => s.attendance);
    if (!marked.length) return null;
    return Math.round(
      (marked.filter((s) => s.attendance === 'attended').length / marked.length) * 100,
    );
  });

  private request = 0;
  constructor() {
    // recharge la semaine affichée (GET /api/coach/schedule)
    effect(() => {
      this.weekStart();
      this.reload();
    });
  }

  protected async reload(): Promise<void> {
    const req = ++this.request;
    this.loading.set(true);
    try {
      const res = await this.api.schedule(
        toIso(this.weekStart()),
        toIso(addDays(this.weekStart(), 6)),
      );
      if (req !== this.request) return;
      this.sessions.set(res.sessions);
      this.blocks.set(res.blocks);
      this.plan.replaceCoach(res.coach);
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      if (req === this.request) this.loading.set(false);
    }
  }

  protected shift(dir: -1 | 1): void {
    this.cursor.set(addDays(this.cursor(), 7 * dir));
  }
  protected sessionAt(iso: string, hour: number): CoachSession | undefined {
    return this.sessions().find((s) => s.date === iso && s.hour === hour);
  }
  protected blockAt(iso: string, hour: number): CoachBlock | undefined {
    return this.blocks().find((b) => b.date === iso && b.hour === hour);
  }
  protected start(s: { date: string; hour: number }): Date {
    const d = fromIso(s.date);
    d.setHours(s.hour);
    return d;
  }
  protected isPast(iso: string, hour: number): boolean {
    return this.start({ date: iso, hour }) <= new Date();
  }

  protected async block(date: string, hours: number[]): Promise<void> {
    this.busy.set(true);
    try {
      const created = await this.api.block(date, hours);
      this.blocks.update((l) => [...l, ...created]);
      if (hours.length > 1)
        this.toasts.success(
          created.length
            ? `${created.length} slot${created.length > 1 ? 's' : ''} marked unavailable.`
            : 'No free slot to block in that range.',
        );
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
  protected blockRange(): void {
    if (!this.offDate || this.offTo <= this.offFrom) {
      this.toasts.error('Choose a day and an end time after the start time.');
      return;
    }
    const hours = Array.from({ length: this.offTo - this.offFrom }, (_, i) => this.offFrom + i);
    this.block(this.offDate, hours).then(() => {
      // affiche la semaine du jour bloqué
      this.cursor.set(fromIso(this.offDate));
    });
  }
  protected async unblock(b: CoachBlock): Promise<void> {
    try {
      await this.api.unblock(b.id);
      this.blocks.update((l) => l.filter((x) => x.id !== b.id));
    } catch (err) {
      this.toasts.error(errorMessage(err));
    }
  }

  protected async mark(s: CoachSession, attendance: Attendance): Promise<void> {
    const value = s.attendance === attendance ? null : attendance; // second clic : efface
    try {
      await this.api.setAttendance(s.id, value);
      const next = { ...s, attendance: value };
      this.sessions.update((l) => l.map((x) => (x.id === s.id ? next : x)));
      this.open.set(next);
    } catch (err) {
      this.toasts.error(errorMessage(err));
    }
  }
  protected async cancel(s: CoachSession): Promise<void> {
    this.busy.set(true);
    try {
      await this.api.cancelSession(s.id, this.reason);
      this.sessions.update((l) => l.filter((x) => x.id !== s.id));
      this.toasts.success(`Session cancelled. ${s.member.name} has been notified.`);
      this.closeModal();
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
  protected closeModal(): void {
    this.open.set(null);
    this.reason = '';
  }
}
