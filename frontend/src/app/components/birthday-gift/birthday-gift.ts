import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/icon';
import { ToastService } from '../../shared/ui/toast';
import { BirthdayService } from '../../core/birthday.service';
import { UserService } from '../../core/user.service';
import { errorMessage } from '../../core/api';

/**
 * Carte « Joyeux anniversaire » du dashboard : barre protéinée offerte aux adhérents
 * dont l'abonnement est actif, à réclamer puis retirer à l'accueil dans les 48 h.
 */
@Component({
  selector: 'app-birthday-gift',
  imports: [DatePipe, RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './birthday-gift.html',
  styleUrl: './birthday-gift.css',
})
export class BirthdayGift implements OnInit {
  protected birthday = inject(BirthdayService);
  protected user = inject(UserService);
  private toasts = inject(ToastService);
  protected readonly claiming = signal(false);
  /** Vrai juste après la réclamation : petite animation de célébration */
  protected readonly celebrate = signal(false);

  ngOnInit(): void {
    this.birthday.load().catch(() => undefined); // facultatif : le dashboard s'affiche sans
  }

  protected async claimGift(): Promise<void> {
    this.claiming.set(true);
    try {
      await this.birthday.claim(); // POST /api/birthday/claim
      this.celebrate.set(true);
      setTimeout(() => this.celebrate.set(false), 2400);
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.claiming.set(false);
    }
  }
}
