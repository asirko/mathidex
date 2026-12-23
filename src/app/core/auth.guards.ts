import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';

import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

/** Page de connexion, hors coquille. */
export const URL_CONNEXION = '/connexion';
/** Page ouverte par défaut une fois connecté. */
export const URL_ACCUEIL = '/collection';
/** Paramètre de `/connexion` qui garde la page demandée avant la redirection. */
export const PARAM_RETOUR = 'retour';

/**
 * URL où revenir après la connexion. N'accepte qu'un chemin interne (`/…`, pas `//…`),
 * jamais la page de connexion elle-même ; sinon l'accueil.
 */
export function urlDeRetour(retour: string | null | undefined): string {
  if (!retour || !retour.startsWith('/') || retour.startsWith('//') || retour.startsWith('/\\')) {
    return URL_ACCUEIL;
  }
  const chemin = retour.split(/[?#]/)[0];
  if (chemin === URL_CONNEXION || chemin.startsWith(`${URL_CONNEXION}/`)) return URL_ACCUEIL;
  return retour;
}

/** Paramètres de `/connexion` pour revenir à `url` ; rien si c'est l'accueil. */
export function parametresConnexion(url: string): Record<string, string> {
  const retour = urlDeRetour(url);
  return retour === URL_ACCUEIL || url === '/' ? {} : { [PARAM_RETOUR]: retour };
}

/** Arbre d'URL de la page de connexion, avec la page à rouvrir ensuite. */
export function versConnexion(router: Router, url: string): UrlTree {
  return router.createUrlTree([URL_CONNEXION], { queryParams: parametresConnexion(url) });
}

/**
 * Réservé aux utilisateurs connectés. Attend l'état initial de Firebase (pas de flash de
 * la page de connexion au rechargement), sinon renvoie vers `/connexion?retour=<url>`.
 */
export const connecteGuard: CanActivateFn = async (_route, etat) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.attendrePret();
  return auth.connecte() ? true : versConnexion(router, etat.url);
};

/** Pages de mise au point : libres en développement, réservées aux connectés en production. */
export const connecteEnProductionGuard: CanActivateFn = (route, etat) =>
  environment.production ? connecteGuard(route, etat) : true;

/**
 * Page d'invitation (E4-09, ADR 0024) : ouverte à tous, mais un compte hors liste blanche
 * doit y rester connecté pour accepter. Posé en garde, avant le chargement de la page, pour
 * précéder la restauration de la session au démarrage : sinon `AuthService` la fermerait.
 * La page lève ce réglage en se fermant.
 */
export const invitationGuard: CanActivateFn = () => {
  inject(AuthService).garderSessionHorsListe(true);
  return true;
};

/** Garde inverse de `/connexion` : un utilisateur déjà connecté repart vers sa page. */
export const deconnecteGuard: CanActivateFn = async (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.attendrePret();
  return auth.connecte()
    ? router.parseUrl(urlDeRetour(route.queryParamMap.get(PARAM_RETOUR)))
    : true;
};
