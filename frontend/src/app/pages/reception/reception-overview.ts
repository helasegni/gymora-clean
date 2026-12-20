import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe, TitleCasePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/icon';
import { Skeleton } from '../../shared/ui/skeleton';
import { Modal } from '../../shared/ui/modal';
import { Spinner } from '../../shared/ui/spinner';
import { ToastService } from '../../shared/ui/toast';
import { ReceptionOverviewData, ReceptionService } from '../../core/staff.service';
import { CalendarService } from '../../core/calendar.service';
import { GymDay } from '../../core/models';
import { errorMessage } from '../../core/api';
import { fromIso, hourLabel } from '../../core/date-utils';
import { Letters } from '../../shared/ui/letters';

/** Tableau de bord de l'accueil : paiements attendus, commandes prêtes, messages, calendrier */
@Component({
  selector: 'app-reception-overview',
  imports: [
    Letters,
    DatePipe,
    TitleCasePipe,
    FormsModule,
    RouterLink,
    Icon,
    Skeleton,
    Modal,
    Spinner,
  ],
  styleUrls: ['../staff.css', './reception-overview.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reception-overview.html',
})
export class ReceptionOverview implements OnInit {
  private api = inject(ReceptionService);
  private toasts = inject(ToastService);
  protected calendar = inject(CalendarService);
  protected readonly data = signal<ReceptionOverviewData | null>(null);
  // ----- annonce par e-mail
  protected readonly announcing = signal(false);
  protected readonly sending = signal(false);
  protected readonly announceError = signal('');
  protected subject = '';
  protected message = '';
  protected readonly today = new Date();
  protected readonly fromIso = fromIso;

  async ngOnInit(): Promise<void> {
    try {
      this.data.set(await this.api.overview());
    } catch (err) {
      this.toasts.error(errorMessage(err));
    }
  }

  protected readonly redeeming = signal<string | null>(null);
  /** POST /api/reception/birthday-rewards/:code/redeem */
  protected async redeem(code: string): Promise<void> {
    this.redeeming.set(code);
    try {
      await this.api.redeemBirthday(code);
      this.data.update(
        (d) => d && { ...d, birthdayRewards: d.birthdayRewards.filter((g) => g.code !== code) },
      );
      this.toasts.success('Protein bar handed over. 🎉');
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.redeeming.set(null);
    }
  }

  protected openAnnounce(): void {
    this.subject = '';
    this.message = '';
    this.announceError.set('');
    this.announcing.set(true);
  }
  /** POST /api/reception/announcements : notification + e-mail à chaque adhérent */
  protected async announce(): Promise<void> {
    if (this.subject.trim().length < 3 || this.message.trim().length < 10) {
      this.announceError.set('Write a subject (3+ characters) and a message (10+ characters).');
      return;
    }
    this.sending.set(true);
    this.announceError.set('');
    try {
      const res = await this.api.announce(this.subject.trim(), this.message.trim());
      this.announcing.set(false);
      this.toasts.success(
        `Announcement sent to ${res.notified} member${res.notified === 1 ? '' : 's'} (${res.emailed} email${res.emailed === 1 ? '' : 's'}).`,
      );
    } catch (err) {
      this.announceError.set(errorMessage(err));
    } finally {
      this.sending.set(false);
    }
  }

  protected label(d: GymDay): string {
    return d.openHour === null || d.closeHour === null
      ? 'Closed'
      : `${hourLabel(d.openHour)} – ${hourLabel(d.closeHour)}`;
  }
}
