import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { Letters } from '../../shared/ui/letters';

interface Block {
  title: string;
  text: string;
}
const PAGES: Record<string, { title: string; intro: string; blocks: Block[] }> = {
  about: {
    title: 'About Gymora',
    intro:
      'Gymora is a smart gym management platform for everyone — women and men, beginners and athletes.',
    blocks: [
      {
        title: 'Our mission',
        text: 'Make training simple, consistent and motivating with personalized plans, expert coaches and clear progress tracking.',
      },
      {
        title: 'What you can do',
        text: 'Follow your stats, book CrossFit, Abs or private coaching sessions, explore the exercise library and shop supplements.',
      },
      {
        title: 'Built at SUP’COM',
        text: 'Gymora is a university web project (INDP2 F, 2025–2026) built with Angular and Node.js.',
      },
    ],
  },
  help: {
    title: 'Help',
    intro: 'Answers to the most common questions.',
    blocks: [
      {
        title: 'How do I book a session?',
        text: 'Open My Plan, choose a session type (CrossFit, Abs or Private Coach), then click a free slot in the calendar.',
      },
      {
        title: 'How do I choose my coach?',
        text: 'Open Coaches, press “Set as my coach”, then “Book a session”: your coach is pre-selected for Private Coach bookings in My Plan.',
      },
      {
        title: 'How do I get my supplements?',
        text: 'There is no delivery: order on Supplements, wait until the order shows “Ready for pickup”, then show your pickup code and pay at the gym reception.',
      },
      {
        title: 'How do I change my plan?',
        text: 'Go to Subscription, pick Basic, Pro or Elite and choose monthly or yearly billing. You can cancel anytime.',
      },
      {
        title: 'How do I update my profile or gender?',
        text: 'Open Settings → Account & Profile, edit your details and press “Save changes”.',
      },
      {
        title: 'I forgot my password',
        text: 'Use “Forgot password?” on the login page and follow the link we send you.',
      },
    ],
  },
  terms: {
    title: 'Terms of use',
    intro: 'By using Gymora you agree to the following terms.',
    blocks: [
      {
        title: 'Account',
        text: 'You are responsible for keeping your credentials confidential and for the accuracy of the information you provide.',
      },
      {
        title: 'Subscriptions',
        text: 'Plans renew automatically each billing period and can be cancelled at any time from the Subscription page.',
      },
      {
        title: 'Health',
        text: 'Training involves risk. Consult a professional before starting a new program; Gymora does not provide medical advice.',
      },
    ],
  },
  privacy: {
    title: 'Privacy policy',
    intro: 'We only collect the data needed to run your account and personalize your training.',
    blocks: [
      {
        title: 'Data we collect',
        text: 'Profile details, body measurements you enter, bookings, favorites and orders.',
      },
      {
        title: 'How we use it',
        text: 'To provide the service, personalize your plan and process payments. We do not sell your data.',
      },
      {
        title: 'Your rights',
        text: 'You can edit or delete your information from Settings or by contacting support.',
      },
    ],
  },
};

@Component({
  selector: 'app-info-page',
  imports: [Letters, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (page(); as p) {
      <article class="page doc">
        <span class="eyebrow">Gymora</span>
        <h1 class="page-title"><app-letters [text]="p.title" /></h1>
        <p class="page-sub intro">{{ p.intro }}</p>
        @for (b of p.blocks; track b.title) {
          <section class="card">
            <h2>{{ b.title }}</h2>
            <p>{{ b.text }}</p>
          </section>
        }
        <section class="card cta">
          <div>
            <h2>Still have a question?</h2>
            <p>Our team answers every message within 24 hours.</p>
          </div>
          <a class="btn btn-primary" routerLink="/contact">Contact us</a>
        </section>
      </article>
    }
  `,
  styles: [
    `
      .doc {
        max-width: 820px;
        display: grid;
        gap: 14px;
      }
      .intro {
        font-size: 14px;
        margin-bottom: 8px;
      }
      h2 {
        font-size: 16px;
        margin-bottom: 6px;
      }
      p {
        color: var(--muted);
        line-height: 1.6;
      }
      .cta {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        border-color: rgba(242, 87, 45, 0.4);
      }
    `,
  ],
})
export class InfoPage {
  private route = inject(ActivatedRoute);
  private readonly key = toSignal(this.route.data.pipe(map((d) => d['page'] as string)), {
    initialValue: 'about',
  });
  protected readonly page = computed(() => PAGES[this.key()]);
}
