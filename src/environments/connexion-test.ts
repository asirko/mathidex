import type { Type } from '@angular/core';

/**
 * Production : aucune connexion de test (ADR 0040). La configuration `development`
 * remplace ce fichier par `connexion-test.development.ts` ; `npm run build` vérifie
 * qu'aucune trace de la connexion de test n'arrive dans le build de production.
 */
export const composantConnexionTest: Type<unknown> | null = null;
