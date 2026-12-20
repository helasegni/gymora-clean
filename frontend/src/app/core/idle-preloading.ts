import { Injectable } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { Observable, switchMap, timer } from 'rxjs';

/**
 * Préchargement des pages « lazy » une fois le navigateur au repos.
 * La première page s'affiche sans concurrence, puis les autres sont téléchargées en arrière-plan :
 * la navigation suivante est instantanée, sans pénaliser le temps de chargement initial (Lighthouse : TBT, LCP).
 * Désactivé si l'utilisateur a activé l'économie de données.
 */
@Injectable({ providedIn: 'root' })
export class IdlePreloading implements PreloadingStrategy {
  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
      ?.saveData;
    if (saveData || route.data?.['preload'] === false) return new Observable((s) => s.complete());
    return timer(2500).pipe(switchMap(() => load()));
  }
}
