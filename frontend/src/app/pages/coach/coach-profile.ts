import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Icon } from '../../shared/icon';
import { Spinner } from '../../shared/ui/spinner';
import { ToastService } from '../../shared/ui/toast';
import { CoachService } from '../../core/staff.service';
import { Coach } from '../../core/models';
import { PlanService } from '../../core/plan.service';
import { errorMessage } from '../../core/api';
import { IMAGE_TYPES, readPhoto } from '../../core/image';
import { Letters } from '../../shared/ui/letters';

/** Fiche publique du coach (page Coaches des adhérents) : spécialité, biographie, photo */
@Component({
  selector: 'app-coach-profile',
  imports: [Letters, FormsModule, Icon, Spinner],
  styleUrls: ['../staff.css', './coach-profile.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './coach-profile.html',
})
export class CoachProfile implements OnInit {
  private api = inject(CoachService);
  private plan = inject(PlanService);
  private toasts = inject(ToastService);
  protected readonly imageTypes = IMAGE_TYPES;
  protected readonly name = signal('');
  protected readonly photo = signal('');
  protected specialty = '';
  protected bio = '';
  protected readonly saving = signal(false);
  /** Fiche enregistrée : référence pour « Discard changes » */
  private saved: Coach | null = null;

  async ngOnInit(): Promise<void> {
    try {
      this.fill(await this.api.profile());
    } catch (err) {
      this.toasts.error(errorMessage(err));
    }
  }

  private fill(c: Coach): void {
    this.saved = c;
    this.name.set(c.name);
    this.photo.set(c.photo);
    this.specialty = c.specialty;
    this.bio = c.bio;
  }
  /** Des modifications n'ont pas encore été enregistrées */
  protected dirty(): boolean {
    const c = this.saved;
    return (
      !!c && (c.specialty !== this.specialty || c.bio !== this.bio || c.photo !== this.photo())
    );
  }
  protected discard(): void {
    if (this.saved) this.fill(this.saved);
    this.toasts.success('Changes discarded.');
  }

  /** Photo choisie : aperçu immédiat, enregistrée avec la fiche */
  protected async pick(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      this.photo.set(await readPhoto(file, 800));
    } catch (err) {
      this.toasts.error((err as Error).message);
    }
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    try {
      const coach = await this.api.updateProfile({
        specialty: this.specialty,
        bio: this.bio,
        photo: this.photo(),
      });
      this.plan.replaceCoach(coach);
      this.saved = coach;
      this.toasts.success('Your coach profile was updated.');
    } catch (err) {
      this.toasts.error(errorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
