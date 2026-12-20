import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { Icon } from '../../shared/icon';
import { Modal } from '../../shared/ui/modal';
import { EmptyState } from '../../shared/ui/empty-state';
import { Difficulty, Exercise, Muscle } from '../../core/models';
import { ExerciseService, MUSCLES, inGroup } from '../../core/exercise.service';
import { UserService } from '../../core/user.service';
import { Letters } from '../../shared/ui/letters';

const ORDER: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };

@Component({
  selector: 'app-exercises',
  imports: [Letters, Icon, Modal, EmptyState],
  templateUrl: './exercises.html',
  styleUrl: './exercises.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Exercises {
  protected svc = inject(ExerciseService);
  private user = inject(UserService);
  protected readonly muscles = MUSCLES;

  /** Illustration adaptée au profil : version féminine si elle existe, sinon l'image par défaut */
  private readonly female = computed(() => this.user.profile().gender === 'female');
  protected pic(e: Exercise): string | null | undefined {
    return (this.female() && e.imageFemale) || e.image;
  }

  /** ?q=... (envoyé par la barre de recherche globale – withComponentInputBinding) */
  readonly q = input<string | undefined>();

  protected readonly muscle = signal<Muscle | null>('chest');
  protected readonly query = linkedSignal(() => this.q() ?? '');
  protected readonly sort = signal<'difficulty-asc' | 'difficulty-desc' | 'name'>('difficulty-asc');
  protected readonly onlyFav = signal(false);
  protected readonly selected = signal<Exercise | null>(null);

  protected readonly list = computed(() => {
    const q = this.query().trim().toLowerCase();
    const m = this.muscle();
    const fav = this.svc.favorites();
    const items = this.svc.all().filter(
      (e) =>
        (!this.female() || !!e.imageFemale) && // profil féminin : seulement les exercices illustrés au féminin
        (!m || q || inGroup(e.muscle, m)) && // une recherche porte sur toute la bibliothèque
        (!this.onlyFav() || fav.has(e.id)) &&
        (!q ||
          e.name.toLowerCase().includes(q) ||
          e.muscle.includes(q) ||
          e.equipment.toLowerCase().includes(q)),
    );
    const s = this.sort();
    return items.sort((a, b) =>
      s === 'name'
        ? a.name.localeCompare(b.name)
        : s === 'difficulty-asc'
          ? ORDER[a.difficulty] - ORDER[b.difficulty] || a.name.localeCompare(b.name)
          : ORDER[b.difficulty] - ORDER[a.difficulty] || a.name.localeCompare(b.name),
    );
  });

  protected readonly muscleLabel = computed(
    () => MUSCLES.find((x) => x.id === this.muscle())?.label ?? 'All muscles',
  );

  protected pickMuscle(m: Muscle): void {
    this.muscle.set(m);
    this.query.set('');
  }
  protected label(m: Muscle): string {
    return MUSCLES.find((x) => x.id === m)!.label;
  }
  protected onSort(v: string): void {
    this.sort.set(v as 'difficulty-asc' | 'difficulty-desc' | 'name');
  }
}
