import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withPreloading,
  withViewTransitions,
} from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './core/api';
import { IdlePreloading } from './core/idle-preloading';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])), // appels à l'API Node.js + JWT
    provideRouter(
      routes,
      withComponentInputBinding(), // ?q=... → input() de la page
      withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' }), // /supplements#cart
      withPreloading(IdlePreloading), // autres pages téléchargées en arrière-plan, navigateur au repos
      withViewTransitions({ skipInitialTransition: true }), // fondu entre les pages (View Transitions API)
    ),
  ],
};
