import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Icon } from '../../shared/icon';
import { Skeleton } from '../../shared/ui/skeleton';
import { Spinner } from '../../shared/ui/spinner';
import { EmptyState } from '../../shared/ui/empty-state';
import { ToastService } from '../../shared/ui/toast';
import { ReceptionService } from '../../core/staff.service';
import { TOPICS } from '../../core/contact.service';
import { ContactTopic, StaffMessage } from '../../core/models';
import { errorMessage } from '../../core/api';
import { Letters } from '../../shared/ui/letters';

/** Messages envoyés depuis la page Contact : lecture et réponse (l'adhérent est notifié) */
@Component({
  selector: 'app-reception-messages',
  imports: [Letters, DatePipe, FormsModule, Icon, Skeleton, Spinner, EmptyState],
  styleUrls: ['../staff.css', './reception-messages.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reception-messages.html',
})
export class ReceptionMessages implements OnInit {
  private api = inject(ReceptionService);
  private toasts = inject(ToastService);
  protected readonly messages = signal<StaffMessage[]>([]);
  protected readonly loading = signal(true);
  protected readonly onlyOpen = signal(true);
  protected readonly busy = signal<number | null>(null);
  protected readonly drafts = signal<Partial<Record<number, string>>>({});
  protected readonly openCount = computed(
    () => this.messages().filter((m) => m.status === 'open').length,
  );
  protected readonly visible = computed(() =>
    this.messages().filter((m) => !this.onlyOpen() || m.status === 'open'),
  );

  async ngOnInit(): Promise<void> {
    try {
      this.messages.set(await this.api.messages());
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  protected topic(id: ContactTopic): string {
    return TOPICS.find((t) => t.id === id)?.label ?? id;
  }
  protected setDraft(id: number, text: string): void {
    this.drafts.update((d) => ({ ...d, [id]: text }));
  }
  protected async send(m: StaffMessage): Promise<void> {
    this.busy.set(m.id);
    try {
      const updated = await this.api.reply(m.id, (this.drafts()[m.id] ?? '').trim());
      this.messages.update((l) =>
        l.map((x) => (x.id === m.id ? { ...updated, member: m.member } : x)),
      );
      this.toasts.success(`Reply sent to ${m.member.name}.`);
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.busy.set(null);
    }
  }
}
