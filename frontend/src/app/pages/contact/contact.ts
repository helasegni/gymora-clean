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
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Icon } from '../../shared/icon';
import { Spinner } from '../../shared/ui/spinner';
import { Skeleton } from '../../shared/ui/skeleton';
import { EmptyState } from '../../shared/ui/empty-state';
import { ToastService } from '../../shared/ui/toast';
import { ContactService, TOPICS } from '../../core/contact.service';
import { ContactTopic } from '../../core/models';
import { UserService } from '../../core/user.service';
import { errorMessage } from '../../core/api';
import { Letters } from '../../shared/ui/letters';

/** Page Contact : formulaire envoyé à l'API et historique des messages de l'adhérent */
@Component({
  selector: 'app-contact',
  imports: [Letters, DatePipe, FormsModule, Icon, Spinner, Skeleton, EmptyState],
  templateUrl: './contact.html',
  styleUrl: './contact.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Contact implements OnInit {
  protected svc = inject(ContactService);
  protected user = inject(UserService);
  private toasts = inject(ToastService);
  protected readonly topics = TOPICS;

  protected readonly topic = signal<ContactTopic>('general');
  protected readonly subject = signal('');
  protected readonly body = signal('');
  protected readonly sending = signal(false);
  /** Les erreurs ne s'affichent qu'après une première tentative d'envoi */
  protected readonly submitted = signal(false);
  protected readonly loadError = signal('');

  constructor() {
    // /contact?topic=feedback (menu du compte) : sujet présélectionné
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((q) => {
        const t = TOPICS.find((x) => x.id === q.get('topic'));
        if (t) this.topic.set(t.id);
      });
  }

  // ----- validation côté client (le serveur refait les mêmes contrôles)
  protected readonly subjectError = computed(() => {
    const n = this.subject().trim().length;
    return n < 3
      ? 'Enter a subject (at least 3 characters).'
      : n > 120
        ? 'The subject is too long (120 characters max).'
        : '';
  });
  protected readonly bodyError = computed(() => {
    const n = this.body().trim().length;
    return n < 10
      ? 'Describe your request (at least 10 characters).'
      : n > 2000
        ? 'The message is too long (2000 characters max).'
        : '';
  });

  protected readonly channels = [
    { icon: 'mail', title: 'Email', text: 'support@gymora.tn' },
    { icon: 'phone', title: 'Phone', text: '+216 71 000 000' },
    { icon: 'pin', title: 'Gym', text: 'Cité Technologique des Communications, Ariana' },
  ] as const;

  async ngOnInit(): Promise<void> {
    try {
      await this.svc.load();
    } catch (err) {
      // GET /api/contact
      this.loadError.set(errorMessage(err));
    }
  }

  protected topicLabel(id: ContactTopic): string {
    return TOPICS.find((t) => t.id === id)?.label ?? id;
  }

  protected async send(): Promise<void> {
    this.submitted.set(true);
    if (this.subjectError() || this.bodyError()) return;
    this.sending.set(true);
    try {
      await this.svc.send({
        topic: this.topic(),
        subject: this.subject().trim(),
        body: this.body().trim(),
      }); // POST /api/contact
      this.toasts.success('Message sent to the reception desk. They reply within 24 hours.');
      this.subject.set('');
      this.body.set('');
      this.submitted.set(false);
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.sending.set(false);
    }
  }
}
