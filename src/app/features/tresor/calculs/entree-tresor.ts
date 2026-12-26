/**
 * Entrée compacte des calculs du Trésor (ADR 0047, E9-01) : les seuls champs utiles de
 * chaque ligne, en valeurs simples (nombres, chaînes, dates en millisecondes, prix en
 * centimes entiers). Aucun objet Firestore ni `Date` : l'entrée se recopie telle quelle
 * vers un Web Worker (E9-02).
 */

import { CollectionCard, Variant } from '../../../data/cartes/collection-card.models';
import { prixAffiche } from '../../collection/collection-vue';

/** Une ligne de la collection, réduite à ce que le Trésor calcule ou affiche. */
export interface LigneTresor {
  /** Id du document de la ligne. */
  id: string;
  tcgdexId: string;
  nom: string;
  setId: string;
  localId: string;
  imageUrl: string;
  variant: Variant;
  /** Exemplaires de la ligne, entier ≥ 1. */
  quantite: number;
  /** Date d'ajout, en millisecondes. */
  ajouteeLe: number;
  /** Prix unitaire affiché aujourd'hui (`prixAffiche`), en centimes ; `null` sans prix. */
  prix: number | null;
  /** Estimation actuelle, en centimes : prix d'avant l'historique quand il est vide. */
  estimation: number | null;
  /** Prix vérifié, en centimes, compté à partir de `verifieLe`. */
  prixVerifie: number | null;
  /** Date du prix vérifié, en millisecondes. */
  verifieLe: number | null;
  /** Dates de `priceHistory`, en millisecondes, croissantes. */
  datesHistorique: ArrayLike<number>;
  /** Prix de `priceHistory`, en centimes, alignés sur `datesHistorique`. */
  prixHistorique: ArrayLike<number>;
  /** Rareté TCGdex ; `null` si inconnue. */
  rarete: string | null;
  /** Premier type, sinon la catégorie (Dresseur, Énergie) ; `null` si inconnu. */
  type: string | null;
}

/** Ce que reçoit le calcul : l'instant du calcul et les lignes. */
export interface EntreeTresor {
  /** « Maintenant », en millisecondes : fin de la courbe et des variations. */
  maintenant: number;
  lignes: LigneTresor[];
}

/** Euros → centimes entiers (0,1 + 0,2 fait bien 30 centimes). */
export function enCentimes(eur: number): number {
  return Math.round(eur * 100);
}

/** Ligne compacte d'une carte de la collection. */
export function versLigneTresor(carte: CollectionCard): LigneTresor {
  const prix = prixAffiche(carte);
  const points = carte.priceHistory;
  let trie = true;
  for (let i = 1; i < points.length && trie; i++) {
    trie = points[i - 1].date.getTime() <= points[i].date.getTime();
  }
  const historique = trie
    ? points
    : [...points].sort((a, b) => a.date.getTime() - b.date.getTime());
  return {
    id: carte.id,
    tcgdexId: carte.tcgdexId,
    nom: carte.name,
    setId: carte.setId,
    localId: carte.localId,
    imageUrl: carte.imageUrl,
    variant: carte.variant,
    quantite: carte.quantity,
    ajouteeLe: carte.addedAt.getTime(),
    prix: prix === null ? null : enCentimes(prix),
    estimation: carte.estimatedPrice ? enCentimes(carte.estimatedPrice.eur) : null,
    prixVerifie: carte.verifiedPrice ? enCentimes(carte.verifiedPrice.eur) : null,
    verifieLe: carte.verifiedPrice ? carte.verifiedPrice.verifiedAt.getTime() : null,
    datesHistorique: historique.map((p) => p.date.getTime()),
    prixHistorique: historique.map((p) => enCentimes(p.eur)),
    rarete: carte.details?.rarity ?? null,
    type: carte.details ? (carte.details.types[0] ?? carte.details.category) : null,
  };
}

/** Entrée du calcul pour des cartes de la collection, à l'instant `maintenant`. */
export function versEntreeTresor(
  cartes: readonly CollectionCard[],
  maintenant: Date,
): EntreeTresor {
  return { maintenant: maintenant.getTime(), lignes: cartes.map(versLigneTresor) };
}
