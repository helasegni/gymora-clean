import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Exercise, Muscle } from './models';
import { API } from './api';

/** Groupes musculaires (onglets de la bibliothèque) et leur pictogramme (public/images/muscles) */
export const MUSCLES: { id: Muscle; label: string; icon: string }[] = (
  [
    ['chest', 'Chest'],
    ['back', 'Back'],
    ['shoulders', 'Shoulders'],
    ['arms', 'Arms', 'biceps'],
    ['biceps', 'Biceps'],
    ['triceps', 'Triceps'], // Arms = biceps + triceps
    ['legs', 'Legs'],
    ['calves', 'Calves'],
    ['abs', 'Abs'],
  ] as [Muscle, string, string?][]
).map(([id, label, icon = id]) => ({ id, label, icon: `images/muscles/${icon}.webp` }));

/** « Arms » regroupe les exercices de biceps et de triceps */
export const inGroup = (muscle: Muscle, tab: Muscle): boolean =>
  muscle === tab || (tab === 'arms' && (muscle === 'biceps' || muscle === 'triceps'));

/** Bibliothèque d'exercices (GET /api/exercises) et favoris (/api/favorites) */
@Injectable({ providedIn: 'root' })
export class ExerciseService {
  private http = inject(HttpClient);
  private readonly _all = signal<Exercise[]>([]);
  readonly all = this._all.asReadonly();
  private readonly _fav = signal<string[]>([]);
  readonly favorites = computed(() => new Set(this._fav()));

  async load(): Promise<void> {
    const [exercises, favorites] = await Promise.all([
      firstValueFrom(this.http.get<Exercise[]>(`${API}/exercises`)),
      firstValueFrom(this.http.get<string[]>(`${API}/favorites`)),
    ]);
    this._all.set(exercises);
    this._fav.set(favorites);
  }

  isFavorite(id: string): boolean {
    return this.favorites().has(id);
  }

  /** Mise à jour optimiste : l'interface change tout de suite, puis est annulée si l'API échoue */
  async toggleFavorite(id: string): Promise<void> {
    const wasFav = this.isFavorite(id);
    this._fav.update((l) => (wasFav ? l.filter((x) => x !== id) : [...l, id]));
    try {
      await firstValueFrom(
        wasFav
          ? this.http.delete(`${API}/favorites/${id}`)
          : this.http.put(`${API}/favorites/${id}`, {}),
      );
    } catch {
      this._fav.update((l) => (wasFav ? [...l, id] : l.filter((x) => x !== id)));
    }
  }
}
