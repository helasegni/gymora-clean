import { inject } from '@angular/core';
import { RedirectCommand, ResolveFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { UserService } from './user.service';
import { PlanService } from './plan.service';
import { ExerciseService } from './exercise.service';
import { ShopService } from './shop.service';
import { SubscriptionService } from './subscription.service';
import { OrderService } from './order.service';
import { CalendarService } from './calendar.service';
import { NotificationService } from './notification.service';
import { errorMessage } from './api';

/**
 * Charge les données de l'adhérent depuis l'API avant d'afficher l'espace membre.
 * Exécuté à chaque entrée dans l'espace membre (donc après chaque connexion).
 */
export const memberDataResolver: ResolveFn<boolean | RedirectCommand> = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const loaders = [
    inject(UserService),
    inject(PlanService),
    inject(ExerciseService),
    inject(ShopService),
    inject(SubscriptionService),
    inject(OrderService),
    inject(CalendarService),
    inject(NotificationService),
  ];
  try {
    await Promise.all(loaders.map((s) => s.load()));
    return true;
  } catch (err) {
    // API injoignable ou session invalide : retour à la page de connexion avec un message
    auth.clearSession();
    auth.notice.set(errorMessage(err));
    return new RedirectCommand(router.parseUrl('/login'));
  }
};

/**
 * Interfaces coach et accueil : profil, calendrier de la salle et notifications.
 * Chaque page charge ensuite ses propres données.
 */
export const staffDataResolver: ResolveFn<boolean | RedirectCommand> = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const tasks = [
    inject(UserService).load(),
    inject(PlanService).loadCoaches(), // fiches coachs uniquement (les séances sont celles d'un adhérent)
    inject(CalendarService).load(),
    inject(NotificationService).load(),
  ];
  try {
    await Promise.all(tasks);
    return true;
  } catch (err) {
    auth.clearSession();
    auth.notice.set(errorMessage(err));
    return new RedirectCommand(router.parseUrl('/login'));
  }
};
