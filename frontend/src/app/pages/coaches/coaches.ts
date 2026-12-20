import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/icon';
import { Spinner } from '../../shared/ui/spinner';
import { ToastService } from '../../shared/ui/toast';
import { PlanService } from '../../core/plan.service';
import { UserService } from '../../core/user.service';
import { Coach, Session } from '../../core/models';
import { errorMessage } from '../../core/api';
import { Letters } from '../../shared/ui/letters';

/**
 * Page Coaches : l'adhérent choisit son coach préféré et réserve une séance privée
 * avec n'importe quel coach (la réservation se termine dans My Plan, coach pré-sélectionné).
 */
@Component({
  selector: 'app-coaches',
  imports: [Letters, DatePipe, RouterLink, Icon, Spinner],
  templateUrl: './coaches.html',
  styleUrl: './coaches.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Coaches implements AfterViewInit {
  protected plan = inject(PlanService);
  protected user = inject(UserService);
  private toasts = inject(ToastService);
  private host = inject(ElementRef<HTMLElement>);

  /** ?coach=c3 (clic sur un coach du dashboard) : carte mise en avant */
  readonly coach = input<string | undefined>();

  /** Équipe de coachs de la salle */
  protected readonly team = this.plan.coaches;
  protected readonly preferred = computed(() =>
    this.plan.coach(this.user.profile().preferredCoachId),
  );
  /** Coach en cours d'enregistrement (spinner sur son bouton) */
  protected readonly saving = signal<string | null>(null);

  ngAfterViewInit(): void {
    const id = this.coach();
    if (id)
      this.host.nativeElement.querySelector(`#coach-${id}`)?.scrollIntoView({ block: 'center' });
  }

  protected isPreferred(c: Coach): boolean {
    return this.user.profile().preferredCoachId === c.id;
  }

  /** Prochaine séance réservée avec ce coach */
  protected nextWith(c: Coach): Session | undefined {
    return this.plan.upcoming().find((s) => s.coachId === c.id);
  }
  protected start(s: Session): Date {
    return this.plan.start(s);
  }

  /** Définit (ou retire) le coach préféré : PUT /api/profile { preferredCoachId } */
  protected async togglePreferred(c: Coach): Promise<void> {
    const next = this.isPreferred(c) ? null : c.id;
    this.saving.set(c.id);
    try {
      await this.user.setPreferredCoach(next);
      this.toasts.success(
        next
          ? `Coach ${c.name} is now your coach.`
          : `Coach ${c.name} is no longer your preferred coach.`,
      );
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.saving.set(null);
    }
  }
}
