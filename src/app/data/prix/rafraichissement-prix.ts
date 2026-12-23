import { CollectionCard, EstimatedPrice, PricePoint } from '../cartes/collection-card.models';
import { ajouterAuHistorique } from './historique-prix';

/**
 * Décisions du rafraîchissement des prix estimés (E8-03, ADR 0025). Fonctions pures : les
 * lectures et écritures sont dans `RafraichissementPrixService`.
 */

/** Champs écrits par le rafraîchissement d'une carte. */
export interface MajPrix {
  estimatedPrice: EstimatedPrice | null;
  priceHistory: PricePoint[];
}

/** Vrai si les deux dates tombent le même jour du calendrier local de la tablette. */
export function memeJour(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Faut-il lancer un rafraîchissement de la collection ? Oui si aucun n'a abouti
 * aujourd'hui sur cet appareil (`dernier` : date du dernier passage complet, ou `null`).
 */
export function passageDu(dernier: Date | null, maintenant: Date): boolean {
  return dernier === null || Number.isNaN(dernier.getTime()) || !memeJour(dernier, maintenant);
}

/**
 * Faut-il relire le prix de cette carte ? Oui sans estimation, ou si elle n'a pas été
 * lue aujourd'hui. Une estimation lue aujourd'hui, ici ou sur un autre appareil, suffit.
 */
export function carteARafraichir(carte: CollectionCard, maintenant: Date): boolean {
  const lu = carte.estimatedPrice?.fetchedAt;
  return !lu || !memeJour(lu, maintenant);
}

/**
 * Champs à écrire après une nouvelle lecture du prix, ou `null` s'il n'y a rien à écrire
 * (pas de prix, ni avant ni maintenant).
 *
 * - L'estimation est remplacée par la nouvelle, y compris par `null` si Cardmarket n'a
 *   plus de prix : pas d'estimation périmée affichée comme actuelle (ADR 0022).
 * - L'historique reçoit le nouveau prix s'il change au centime près (ADR 0004, E8-02) ;
 *   une carte sans historique y reçoit son premier point. Il n'est jamais vidé.
 */
export function majPrix(carte: CollectionCard, nouveau: EstimatedPrice | null): MajPrix | null {
  if (nouveau === null) {
    return carte.estimatedPrice === null
      ? null
      : { estimatedPrice: null, priceHistory: [...carte.priceHistory] };
  }
  return {
    estimatedPrice: nouveau,
    priceHistory: ajouterAuHistorique(carte.priceHistory, nouveau.eur, nouveau.fetchedAt),
  };
}
