/**
 * Prix d'une ligne à une date (ADR 0047, « Courbe reconstruite ») : fonction en escalier
 * du temps, partagée par les variations et la courbe.
 *
 * - À partir de « maintenant » : le prix affiché aujourd'hui (le prix vérifié primant).
 * - Avant : le prix vérifié à partir de `verifieLe` ; sinon le dernier point de
 *   l'historique à cette date, le premier s'il n'y en a pas encore ; sans historique,
 *   l'estimation actuelle.
 */

import { LigneTresor } from './entree-tresor';

/** Indice du dernier élément ≤ `t` dans un tableau croissant, -1 s'il n'y en a pas. */
export function dernierIndiceAuPlus(dates: readonly number[], t: number): number {
  let bas = 0;
  let haut = dates.length - 1;
  let trouve = -1;
  while (bas <= haut) {
    const milieu = (bas + haut) >>> 1;
    if (dates[milieu] <= t) {
      trouve = milieu;
      bas = milieu + 1;
    } else {
      haut = milieu - 1;
    }
  }
  return trouve;
}

/**
 * Prix unitaire de la ligne à l'instant `t`, en centimes ; `null` sans prix. Ne regarde pas
 * la date d'ajout : c'est à l'appelant de savoir si la ligne existait déjà.
 */
export function prixALaDate(ligne: LigneTresor, t: number, maintenant: number): number | null {
  if (t >= maintenant) return ligne.prix;
  if (ligne.prixVerifie !== null && ligne.verifieLe !== null && ligne.verifieLe <= t) {
    return ligne.prixVerifie;
  }
  const dates = ligne.datesHistorique;
  if (dates.length === 0) return ligne.estimation;
  return ligne.prixHistorique[Math.max(0, dernierIndiceAuPlus(dates, t))];
}
