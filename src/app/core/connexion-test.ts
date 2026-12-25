import { InjectionToken, Type } from '@angular/core';

import { composantConnexionTest } from '../../environments/connexion-test';

/**
 * Bloc de connexion de test affiché sur l'écran de connexion, sur les émulateurs seulement
 * (ADR 0040) : `null` en production, où `environments/connexion-test.ts` n'est pas
 * remplacé et où le composant n'est donc jamais importé. Jeton plutôt qu'import direct :
 * les tests peuvent le fournir.
 */
export const CONNEXION_TEST = new InjectionToken<Type<unknown> | null>('CONNEXION_TEST', {
  providedIn: 'root',
  factory: () => composantConnexionTest,
});
