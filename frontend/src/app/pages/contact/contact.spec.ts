import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Contact } from './contact';

describe('Contact page', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  /** Crée la page et répond à GET /api/contact avec une liste vide */
  async function render() {
    const fixture = TestBed.createComponent(Contact);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('app-skeleton').length).toBeGreaterThan(0); // squelettes pendant le chargement
    http.expectOne('/api/contact').flush([]);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('shows an empty state once the messages are loaded', async () => {
    const el: HTMLElement = (await render()).nativeElement;
    expect(el.querySelector('app-skeleton')).toBeNull();
    expect(el.querySelector('app-empty-state')?.textContent).toContain('No messages yet');
  });

  it('validates the form before calling the API', async () => {
    const fixture = await render();
    const el: HTMLElement = fixture.nativeElement;
    el.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('.error').length).toBe(2);
    http.expectNone('/api/contact');
  });
});
