import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/** Préfixe de l'API REST Node.js (redirigé vers http://localhost:3000 par proxy.conf.json en développement) */
export const API = '/api';

/** Transforme une erreur HTTP en message lisible pour l'utilisateur */
export function errorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (typeof err.error?.error === 'string') return err.error.error;
    if (err.status === 0 || err.status >= 500)
      return 'Cannot reach the Gymora server. Is the API running (npm start in backend/)?';
  }
  return 'Something went wrong. Please try again.';
}

/**
 * Intercepteur HTTP :
 *  - ajoute le jeton JWT (« Authorization: Bearer … ») aux appels de l'API ;
 *  - déconnecte l'utilisateur si le serveur répond 401 (session expirée ou révoquée).
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.token();
  const request =
    token && req.url.startsWith(API)
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

  return next(request).pipe(
    catchError((err: unknown) => {
      if (token && err instanceof HttpErrorResponse && err.status === 401) {
        auth.logout('Your session has expired. Please log in again.');
      }
      return throwError(() => err);
    }),
  );
};
