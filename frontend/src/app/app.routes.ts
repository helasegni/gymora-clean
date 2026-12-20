import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService, guestGuard, roleGuard } from './core/auth.service';
import { memberDataResolver, staffDataResolver } from './core/member-data.resolver';

/** Paramètres du compte (profil, mot de passe) : même page pour tous les rôles */
const settingsRoute = {
  path: 'settings',
  title: 'Settings · Gymora',
  loadComponent: () => import('./pages/settings/settings').then((m) => m.Settings),
};

export const routes: Routes = [
  // accueil du compte connecté : dashboard (adhérent), planning (coach), tableau de bord (accueil)
  { path: '', pathMatch: 'full', redirectTo: () => inject(AuthService).home() },

  // ----- Pages publiques (Home : Login, Sign Up, Forgot Password)
  {
    path: '',
    loadComponent: () => import('./layout/auth-layout').then((m) => m.AuthLayout),
    canActivate: [guestGuard],
    children: [
      {
        path: 'login',
        title: 'Log in · Gymora',
        loadComponent: () => import('./pages/auth/login').then((m) => m.Login),
      },
      {
        path: 'sign-up',
        title: 'Sign up · Gymora',
        loadComponent: () => import('./pages/auth/sign-up').then((m) => m.SignUp),
      },
      { path: 'signup', redirectTo: 'sign-up' },
      {
        path: 'forgot-password',
        title: 'Forgot password · Gymora',
        loadComponent: () => import('./pages/auth/forgot-password').then((m) => m.ForgotPassword),
      },
      {
        path: 'reset-password',
        title: 'Reset password · Gymora',
        loadComponent: () => import('./pages/auth/reset-password').then((m) => m.ResetPassword),
      },
    ],
  },

  // ----- Interface coach : planning, adhérents suivis, fiche publique
  {
    path: 'coach',
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    canActivate: [roleGuard('coach')],
    resolve: { ready: staffDataResolver },
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'schedule' },
      {
        path: 'schedule',
        title: 'My Schedule · Gymora Coach',
        loadComponent: () => import('./pages/coach/coach-schedule').then((m) => m.CoachSchedule),
      },
      {
        path: 'members',
        title: 'My Members · Gymora Coach',
        loadComponent: () => import('./pages/coach/coach-members').then((m) => m.CoachMembers),
      },
      {
        path: 'profile',
        title: 'Coach Profile · Gymora Coach',
        loadComponent: () => import('./pages/coach/coach-profile').then((m) => m.CoachProfile),
      },
      settingsRoute,
    ],
  },

  // ----- Interface accueil : adhérents et abonnements, commandes, messages, calendrier
  {
    path: 'reception',
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    canActivate: [roleGuard('receptionist')],
    resolve: { ready: staffDataResolver },
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Reception · Gymora',
        loadComponent: () =>
          import('./pages/reception/reception-overview').then((m) => m.ReceptionOverview),
      },
      {
        path: 'members',
        title: 'Members · Gymora Reception',
        loadComponent: () =>
          import('./pages/reception/reception-members').then((m) => m.ReceptionMembers),
      },
      {
        path: 'orders',
        title: 'Orders · Gymora Reception',
        loadComponent: () =>
          import('./pages/reception/reception-orders').then((m) => m.ReceptionOrders),
      },
      {
        path: 'messages',
        title: 'Messages · Gymora Reception',
        loadComponent: () =>
          import('./pages/reception/reception-messages').then((m) => m.ReceptionMessages),
      },
      {
        path: 'calendar',
        title: 'Opening Calendar · Gymora Reception',
        loadComponent: () =>
          import('./pages/reception/reception-calendar').then((m) => m.ReceptionCalendar),
      },
      settingsRoute,
    ],
  },

  // ----- Espace adhérent (connexion requise, données chargées depuis l'API)
  {
    path: '',
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    canActivate: [roleGuard('member')],
    resolve: { ready: memberDataResolver },
    children: [
      {
        path: 'dashboard',
        title: 'Dashboard · Gymora',
        loadComponent: () => import('./pages/dashboard/dashboard').then((m) => m.Dashboard),
      },
      {
        path: 'my-plan',
        title: 'My Plan · Gymora',
        loadComponent: () => import('./pages/my-plan/my-plan').then((m) => m.MyPlan),
      },
      {
        path: 'coaches',
        title: 'Coaches · Gymora',
        loadComponent: () => import('./pages/coaches/coaches').then((m) => m.Coaches),
      },
      {
        path: 'exercises',
        title: 'Exercises Library · Gymora',
        loadComponent: () => import('./pages/exercises/exercises').then((m) => m.Exercises),
      },
      {
        path: 'supplements',
        title: 'Supplements · Gymora',
        loadComponent: () => import('./pages/supplements/supplements').then((m) => m.Supplements),
      },
      {
        path: 'subscription',
        title: 'Subscription · Gymora',
        loadComponent: () =>
          import('./pages/subscription/subscription').then((m) => m.Subscription),
      },
      settingsRoute,
      {
        path: 'contact',
        title: 'Contact · Gymora',
        loadComponent: () => import('./pages/contact/contact').then((m) => m.Contact),
      },
      // Pages du pied de page
      ...(['about', 'help', 'terms', 'privacy'] as const).map((page) => ({
        path: page,
        title: `${page.charAt(0).toUpperCase() + page.slice(1)} · Gymora`,
        data: { page },
        loadComponent: () => import('./pages/info/info-page').then((m) => m.InfoPage),
      })),
    ],
  },

  // ----- Adresse inconnue : page 404
  {
    path: '**',
    title: 'Page not found · Gymora',
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFound),
  },
];
