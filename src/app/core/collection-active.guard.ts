import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router, UrlTree } from '@angular/router';

import { URL_ACCUEIL, parametresConnexion } from './auth.guards';
import { AuthService } from './auth.service';
import { CollectionActiveService } from './collection-active.service';

/** Écran de choix de la collection, hors coquille. */
export const URL_COLLECTIONS = '/collections';

/** `true` si une collection est ouverte après chargement, sinon le choix de la collection. */
async function collectionOuverte(
  collections: CollectionActiveService,
  router: Router,
  url: string,
): Promise<true | UrlTree> {
  await collections.assurerChargement();
  return collections.active()
    ? true
    : router.createUrlTree([URL_COLLECTIONS], { queryParams: parametresConnexion(url) });
}

/**
 * Pages de la coquille : il faut une collection ouverte (E4-06). Sinon (choix à faire,
 * aucune collection, erreur de chargement), direction `/collections?retour=<url>`.
 * Placée en `canActivateChild`, elle passe après `connecteGuard` de la coquille.
 */
export const collectionActiveGuard: CanActivateChildFn = (_route, etat) =>
  collectionOuverte(inject(CollectionActiveService), inject(Router), etat.url);

/** Page « Membres » de la collection active (E4-11), dans la coquille. */
export const URL_MEMBRES = '/membres';

/**
 * Page « Membres » (E4-11, ADR 0024) : réservée au `owner` de la collection ouverte ; un
 * éditeur ou un lecteur repart à l'accueil. Les règles Firestore refusent de toute façon
 * ses écritures : la garde évite seulement une page inutile. Dans la coquille, elle passe
 * après `collectionActiveGuard` ; le chargement est tout de même attendu.
 */
export const proprietaireGuard: CanActivateFn = async (_route, etat) => {
  // inject() avant tout await : le contexte d'injection ne survit pas à l'attente.
  const collections = inject(CollectionActiveService);
  const router = inject(Router);
  const ouverte = await collectionOuverte(collections, router, etat.url);
  if (ouverte !== true) return ouverte;
  return collections.estProprietaire() ? true : router.parseUrl(URL_ACCUEIL);
};

/**
 * Pages qui ajoutent des cartes (le scan) : il faut une collection ouverte, comme
 * `collectionActiveGuard`, et pouvoir la modifier. Un lecteur repart à l'accueil
 * (ADR 0017). À placer après `connecteGuard`.
 */
export const modificationGuard: CanActivateFn = async (_route, etat) => {
  // inject() avant tout await : le contexte d'injection ne survit pas à l'attente.
  const collections = inject(CollectionActiveService);
  const router = inject(Router);
  // Les gardes `canActivate` d'une route démarrent ensemble : on attend l'état initial
  // d'Auth (chargé à la demande, ADR 0026), sans quoi la collection paraîtrait absente.
  await inject(AuthService).attendrePret();
  const ouverte = await collectionOuverte(collections, router, etat.url);
  if (ouverte !== true) return ouverte;
  return collections.peutModifier() ? true : router.parseUrl(URL_ACCUEIL);
};
