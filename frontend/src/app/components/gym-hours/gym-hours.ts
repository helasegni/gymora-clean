import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Icon } from '../../shared/icon';
import { CalendarService } from '../../core/calendar.service';
import { fromIso, hourLabel } from '../../core/date-utils';

/** Carte « Gym Hours » : ouvert / fermé maintenant, horaires de la semaine, jours particuliers à venir */
@Component({
  selector: 'app-gym-hours',
  imports: [DatePipe, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gym-hours.html',
  styleUrl: './gym-hours.css',
})
export class GymHours {
  protected calendar = inject(CalendarService);
  protected readonly hourLabel = hourLabel;
  protected readonly fromIso = fromIso;
  /** Jours particuliers des 45 prochains jours (trois affichés) */
  protected readonly specialDays = computed(() =>
    this.calendar.upcoming(45).map((d) => this.calendar.hoursOn(d.date)),
  );
}
