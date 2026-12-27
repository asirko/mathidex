/**
 * E7-04, E7-08 — Versions d'une carte et nombre d'exemplaires à ajouter. Fonctions pures.
 *
 * L'enfant indique, pour chaque version que TCGdex connaît, combien il en ajoute
 * (ADR 0052). « Édition 1 » est une version comme les autres (ADR 0019).
 */

import { CollectionCard, VARIANTS, Variant } from '../../../data/cartes/collection-card.models';
import { TcgdexVariants } from '../../../data/tcgdex/tcgdex.models';

/** Finitions, du plus courant au plus rare ; « Édition 1 » est à part. */
const FINITIONS: readonly Variant[] = ['normal', 'reverse', 'holo'];

/** Au-delà, c'est une faute de frappe. */
export const EXEMPLAIRES_MAX = 99;

/** Nombre d'exemplaires par version. */
export type Quantites = Readonly<Record<Variant, number>>;

const AUCUN: Quantites = { normal: 0, reverse: 0, holo: 0, firstEdition: 0 };

/**
 * Versions à proposer d'après les `variants` de TCGdex. Sans information (carte non
 * chargée, hors ligne, champ absent ou aucune finition connue), tout est proposé : mieux
 * vaut un choix de trop qu'une version impossible à enregistrer. De même avec `toutes`,
 * quand la version de l'enfant n'est pas dans la liste, parfois incomplète (ADR 0054).
 */
export function versionsAAjouter(
  variants: TcgdexVariants | undefined,
  toutes = false,
): Variant[] {
  if (toutes || !variants || !FINITIONS.some((f) => variants[f])) return [...VARIANTS];
  return VARIANTS.filter((v) => variants[v]);
}

/**
 * Version qui part à un exemplaire : la normale si elle existe (la plus courante), sinon la
 * holo (carte rare, dont la reverse est plus rare encore), sinon la première proposée.
 */
export function versionParDefaut(versions: readonly Variant[]): Variant {
  if (versions.includes('normal')) return 'normal';
  if (versions.includes('holo')) return 'holo';
  return versions[0] ?? 'normal';
}

/** Quantités à l'ouverture : un exemplaire de la version par défaut. */
export function quantitesInitiales(versions: readonly Variant[]): Quantites {
  return { ...AUCUN, [versionParDefaut(versions)]: 1 };
}

/** Un exemplaire de plus ou de moins dans une version, entre 0 et `EXEMPLAIRES_MAX`. */
export function changerQuantite(quantites: Quantites, version: Variant, delta: number): Quantites {
  const n = Math.min(EXEMPLAIRES_MAX, Math.max(0, quantites[version] + delta));
  return { ...quantites, [version]: n };
}

/** Exemplaires déjà possédés par version, lignes additionnées (ADR 0036). */
export function quantitesPossedees(lignes: readonly CollectionCard[]): Quantites {
  const total: Record<Variant, number> = { ...AUCUN };
  for (const l of lignes) total[l.variant] += l.quantity;
  return total;
}

/** Exemplaires à ajouter dans une version. */
export interface Exemplaires {
  variant: Variant;
  quantite: number;
}

/** Versions dont l'enfant ajoute au moins un exemplaire, dans l'ordre du tableau. */
export function exemplairesAAjouter(
  versions: readonly Variant[],
  quantites: Quantites,
): Exemplaires[] {
  return versions
    .map((variant) => ({ variant, quantite: quantites[variant] }))
    .filter(({ quantite }) => quantite > 0);
}

export function totalExemplaires(exemplaires: readonly Exemplaires[]): number {
  return exemplaires.reduce((n, e) => n + e.quantite, 0);
}

/** Bouton de validation : « Ajouter la carte », « Ajouter 3 cartes ». */
export function libelleAjout(total: number): string {
  return total > 1 ? `Ajouter ${total} cartes` : 'Ajouter la carte';
}
