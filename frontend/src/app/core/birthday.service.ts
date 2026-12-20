import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { BirthdayStatus } from './models';
import { API } from './api';

/** Cadeau d'anniversaire de l'adhérent : GET /api/birthday, POST /api/birthday/claim */
@Injectable({ providedIn: 'root' })
export class BirthdayService {
  private http = inject(HttpClient);
  private readonly _status = signal<BirthdayStatus | null>(null);
  readonly status = this._status.asReadonly();

  async load(): Promise<void> {
    this._status.set(await firstValueFrom(this.http.get<BirthdayStatus>(`${API}/birthday`)));
  }

  /** Réclame la barre protéinée : le serveur renvoie le code à présenter à l'accueil */
  async claim(): Promise<void> {
    this._status.set(
      await firstValueFrom(this.http.post<BirthdayStatus>(`${API}/birthday/claim`, {})),
    );
  }
}
