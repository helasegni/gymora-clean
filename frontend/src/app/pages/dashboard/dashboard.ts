import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Icon } from '../../shared/icon';
import { GymHours } from '../../components/gym-hours/gym-hours';
import { UserService } from '../../core/user.service';
import { PlanService } from '../../core/plan.service';
import { SubscriptionService } from '../../core/subscription.service';
import { CalendarService } from '../../core/calendar.service';
import { BirthdayGift } from '../../components/birthday-gift/birthday-gift';
import { BgVideo } from '../../shared/ui/bg-video';
import { fromIso } from '../../core/date-utils';
import { errorMessage } from '../../core/api';
import { DAY_LABELS, addDays, hourLabel, sameDay, startOfWeek, toIso } from '../../core/date-utils';
import { Letters } from '../../shared/ui/letters';

@Component({
  selector: 'app-dashboard',
  imports: [Letters, RouterLink, FormsModule, DatePipe, Icon, GymHours, BirthdayGift, BgVideo],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dashboard {
  protected user = inject(UserService);
  protected plan = inject(PlanService);
  protected sub = inject(SubscriptionService);
  protected calendar = inject(CalendarService);
  protected readonly fromIso = fromIso;

  /** Alerte sous le message de bienvenue : fermeture ou horaires réduits dans les 7 jours */
  protected readonly alert = computed(
    () => this.calendar.upcoming(7).map((d) => this.calendar.hoursOn(d.date))[0],
  );
  protected readonly hourLabel = hourLabel;
  /** Visuel corporel : version féminine ou masculine */
  protected readonly female = computed(() => this.user.profile().gender === 'female');
  /**
   * Étiquettes du visuel, posées au bout extérieur des traits orange dessinés dans chaque image
   * (x, y en % de l'image : coin bas-droit de l'étiquette).
   */
  protected readonly tags = computed(() => {
    const p = this.user.profile();
    const at = Dashboard.ANCHORS[this.female() ? 'female' : 'male'];
    return [
      { label: 'MUSCLE MASS', value: `${p.muscleMassPct} %`, pos: at.muscle },
      { label: 'BODY FAT', value: `${p.bodyFatPct} %`, pos: at.fat },
      { label: 'HEIGHT', value: `${p.heightCm} cm`, pos: at.height },
      { label: 'BMI', value: `${this.user.bmi()}`, pos: at.bmi },
    ].map((t, i) => ({ ...t, x: t.pos[0], y: t.pos[1], delay: 0.1 * i }));
  });
  private static readonly ANCHORS = {
    female: { muscle: [98, 21], fat: [100, 50], height: [27.5, 17.5], bmi: [16, 45] },
    male: { muscle: [95, 17], fat: [95, 44.3], height: [24, 22], bmi: [8.5, 45] },
  };
  protected readonly coaches = this.plan.coaches;

  // ----- Your Stats (mode édition)
  protected readonly editing = signal(false);
  protected readonly weight = signal(0);
  protected readonly height = signal(0);
  protected readonly bodyFat = signal(0);
  protected readonly statsError = signal('');

  protected startEdit(): void {
    const p = this.user.profile();
    this.weight.set(p.weightKg);
    this.height.set(p.heightCm);
    this.bodyFat.set(p.bodyFatPct);
    this.statsError.set('');
    this.editing.set(true);
  }
  protected async saveStats(): Promise<void> {
    try {
      await this.user.update({
        // PUT /api/profile
        weightKg: Math.max(1, +this.weight()),
        heightCm: Math.max(50, +this.height()),
        bodyFatPct: Math.min(70, Math.max(2, +this.bodyFat())),
      });
      this.editing.set(false);
    } catch (err) {
      this.statsError.set(errorMessage(err));
    }
  }

  // ----- Body composition (donut)
  protected readonly donut = computed(
    () => `conic-gradient(var(--accent) ${this.user.profile().bodyFatPct * 3.6}deg, #b9bfe8 0)`,
  );

  // ----- My Plan (aperçu de la semaine en cours)
  protected readonly week = computed(() => {
    const monday = startOfWeek(new Date());
    const sessions = this.plan.sessions();
    return DAY_LABELS.map((label, i) => {
      const d = addDays(monday, i);
      return {
        label,
        day: d.getDate(),
        today: sameDay(d, new Date()),
        sessions: sessions.filter((s) => s.date === toIso(d)).sort((a, b) => a.hour - b.hour),
      };
    });
  });
  protected readonly weekRange = computed(() => {
    const m = startOfWeek(new Date());
    return { from: m, to: addDays(m, 6) };
  });
}
