import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ContactMessage, ContactTopic } from './models';
import { API } from './api';

/** Sujets proposés dans le formulaire de contact (mêmes valeurs que côté serveur) */
export const TOPICS: { id: ContactTopic; label: string }[] = [
  { id: 'general', label: 'General question' },
  { id: 'booking', label: 'Sessions & booking' },
  { id: 'subscription', label: 'Subscription & billing' },
  { id: 'order', label: 'Supplement order' },
  { id: 'technical', label: 'Technical problem' },
  { id: 'feedback', label: 'Feedback & suggestions' },
  { id: 'facility', label: 'Report an issue at the gym' },
];

/** Messages envoyés au support (GET / POST /api/contact) */
@Injectable({ providedIn: 'root' })
export class ContactService {
  private http = inject(HttpClient);
  private readonly _messages = signal<ContactMessage[]>([]);
  readonly messages = this._messages.asReadonly();
  /** true tant que la liste n'est pas arrivée (affichage de squelettes) */
  readonly loading = signal(true);

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      this._messages.set(await firstValueFrom(this.http.get<ContactMessage[]>(`${API}/contact`)));
    } finally {
      this.loading.set(false);
    }
  }

  async send(input: {
    topic: ContactTopic;
    subject: string;
    body: string;
  }): Promise<ContactMessage> {
    const created = await firstValueFrom(this.http.post<ContactMessage>(`${API}/contact`, input));
    this._messages.update((l) => [created, ...l]);
    return created;
  }
}
