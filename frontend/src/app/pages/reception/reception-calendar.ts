import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Icon } from '../../shared/icon';
import { Spinner } from '../../shared/ui/spinner';
import { ToastService } from '../../shared/ui/toast';
import { ReceptionService } from '../../core/staff.service';
import { CalendarService } from '../../core/calendar.service';
import { GymDay } from '../../core/models';
import { errorMessage } from '../../core/api';
import { addDays, fromIso, hourLabel, toIso } from '../../core/date-utils';
import { Letters } from '../../shared/ui/letters';

/**
 * Calendrier d'ouverture : jours fériés (dates des Aïds à confirmer) et fermetures exceptionnelles.
 * Chaque annonce annule les séances hors horaires et notifie les adhérents.
 */
@Component({
  selector: 'app-reception-calendar',
  imports: [Letters, DatePipe, FormsModule, Icon, Spinner],
  styleUrls: ['../staff.css', './reception-calendar.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reception-calendar.html',
})
export class ReceptionCalendar {
  private api = inject(ReceptionService);
  private toasts = inject(ToastService);
  protected calendar = inject(CalendarService);
  protected readonly hourLabel = hourLabel;
  protected readonly fromIso = fromIso;
  protected readonly today = toIso(new Date());
  protected readonly hourOptions = Array.from({ length: 17 }, (_, i) => 6 + i); // 06:00 → 22:00

  protected readonly showPast = signal(false);
  protected readonly days = computed(() => {
    const from = this.showPast() ? toIso(addDays(new Date(), -365)) : this.today;
    return this.calendar.days().filter((d) => d.date >= from);
  });

  // ----- formulaire
  protected readonly editing = signal<string | null>(null);
  protected readonly kind = signal<'closure' | 'holiday'>('closure');
  protected readonly closed = signal(true);
  protected readonly busy = signal(false);
  protected from = this.today;
  protected to = '';
  protected name = '';
  protected note = '';
  protected openHour = 7;
  protected closeHour = 20;

  protected label(d: GymDay): string {
    return d.openHour === null || d.closeHour === null
      ? 'Closed'
      : `${hourLabel(d.openHour)} – ${hourLabel(d.closeHour)}`;
  }

  protected edit(d: GymDay): void {
    this.editing.set(d.date);
    this.kind.set(d.kind);
    this.closed.set(d.openHour === null);
    this.from = d.date;
    this.to = '';
    this.name = d.name;
    this.note = d.note;
    this.openHour = d.openHour ?? 7;
    this.closeHour = d.closeHour ?? 20;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  protected clear(): void {
    this.editing.set(null);
    this.kind.set('closure');
    this.closed.set(true);
    this.from = this.today;
    this.to = '';
    this.name = '';
    this.note = '';
  }

  protected async save(): Promise<void> {
    if (!this.from || this.name.trim().length < 2) {
      this.toasts.error('Choose a date and give a short reason.');
      return;
    }
    this.busy.set(true);
    try {
      const res = await this.api.saveDays({
        from: this.from,
        to: this.to || undefined,
        kind: this.kind(),
        name: this.name.trim(),
        closed: this.closed(),
        openHour: this.closed() ? undefined : this.openHour,
        closeHour: this.closed() ? undefined : this.closeHour,
        note: this.note.trim(),
      });
      // jour déplacé (ex. date de l'Aïd confirmée) : l'ancienne date retrouve ses horaires habituels
      const moved = this.editing();
      if (moved && moved !== this.from && !(this.to && moved >= this.from && moved <= this.to))
        await this.api.resetDay(moved);
      await this.calendar.load();
      this.toasts.success(
        `Members notified in the app${res.emailed ? ` and by email (${res.emailed})` : ''}.${res.cancelled ? ` ${res.cancelled} session${res.cancelled > 1 ? 's' : ''} cancelled.` : ''}`,
      );
      this.clear();
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  protected async reset(d: GymDay): Promise<void> {
    if (!confirm(`Back to regular hours on ${d.date} (${d.name})? Members will be notified.`))
      return;
    try {
      await this.api.resetDay(d.date);
      await this.calendar.load();
      this.toasts.success('Regular hours restored. Members notified in the app and by email.');
    } catch (err) {
      this.toasts.error(errorMessage(err));
    }
  }
}
