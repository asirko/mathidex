import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';

import { parametresConnexion } from './auth.guards';
import { CollectionActiveService } from './collection-active.service';

/** Écran de choix de la collection, hors coquille. */
export const URL_COLLECTIONS = '/collections';

/**
 * Pages de la coquille : il faut une collection ouverte (E4-06). Sinon (choix à faire,
 * aucune collection, erreur de chargement), direction `/collections?retour=<url>`.
 * Placée en `canActivateChild`, elle passe après `connecteGuard` de la coquille.
 */
export const collectionActiveGuard: CanActivateChildFn = async (_route, etat) => {
  const collections = inject(CollectionActiveService);
  const router = inject(Router);
  await collections.assurerChargement();
  return collections.active()
    ? true
    : router.createUrlTree([URL_COLLECTIONS], { queryParams: parametresConnexion(etat.url) });
};
