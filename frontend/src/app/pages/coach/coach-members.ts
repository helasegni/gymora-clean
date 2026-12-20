import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { Icon } from '../../shared/icon';
import { Skeleton } from '../../shared/ui/skeleton';
import { EmptyState } from '../../shared/ui/empty-state';
import { CoachService } from '../../core/staff.service';
import { CoachMember } from '../../core/models';
import { errorMessage } from '../../core/api';
import { fromIso, hourLabel } from '../../core/date-utils';
import { Letters } from '../../shared/ui/letters';

/** Adhérents suivis par le coach : séances avec lui, ou coach préféré */
@Component({
  selector: 'app-coach-members',
  imports: [Letters, DatePipe, Icon, Skeleton, EmptyState],
  styleUrls: ['../staff.css', './coach-members.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './coach-members.html',
})
export class CoachMembers implements OnInit {
  private api = inject(CoachService);
  protected readonly hourLabel = hourLabel;
  protected readonly members = signal<CoachMember[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly query = signal('');
  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.members().filter(
      (m) => !q || m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q),
    );
  });

  async ngOnInit(): Promise<void> {
    try {
      this.members.set(await this.api.members());
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  protected rate(m: CoachMember): number {
    return Math.round((m.attended / (m.attended + m.noShows)) * 100);
  }
  protected when(s: { date: string }): Date {
    return fromIso(s.date);
  }
}
