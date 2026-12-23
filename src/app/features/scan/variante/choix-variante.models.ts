/**
 * E7-04 — Choix de la variante d'une carte. Fonctions pures.
 *
 * L'enfant choisit une finition (Normale, Reverse, Holo) et coche ou non « Édition 1 ».
 * Le modèle n'a qu'un champ `variant` (ADR 0019) : « Édition 1 » cochée donne
 * `firstEdition`, quelle que soit la finition.
 */

import { Variant } from '../../../data/cartes/collection-card.models';
import { TcgdexVariants } from '../../../data/tcgdex/tcgdex.models';

/** Finition d'une carte : toutes les variantes sauf « Édition 1 », qui est une case à part. */
export type Finition = Exclude<Variant, 'firstEdition'>;

/** Ordre d'affichage, du plus courant au plus rare. */
export const FINITIONS: readonly Finition[] = ['normal', 'reverse', 'holo'];

/** Ce que l'écran propose pour une carte. */
export interface VariantesProposees {
  finitions: Finition[];
  /** Case « Édition 1 » montrée. */
  editionUn: boolean;
}

/**
 * Versions à proposer d'après les `variants` de TCGdex. Sans information (carte non
 * chargée, hors ligne, champ absent ou aucune finition connue), tout est proposé : mieux
 * vaut un choix de trop qu'une version impossible à enregistrer.
 */
export function variantesProposees(variants: TcgdexVariants | undefined): VariantesProposees {
  const connues = variants ? FINITIONS.filter((f) => variants[f]) : [];
  if (!variants || connues.length === 0) {
    return { finitions: [...FINITIONS], editionUn: true };
  }
  return { finitions: connues, editionUn: variants.firstEdition };
}

/**
 * Finition choisie d'avance : la normale si elle existe (la plus courante), sinon la holo
 * (carte rare, dont la reverse est plus rare encore), sinon la première proposée.
 */
export function finitionParDefaut(finitions: readonly Finition[]): Finition {
  if (finitions.includes('normal')) return 'normal';
  if (finitions.includes('holo')) return 'holo';
  return finitions[0] ?? 'normal';
}

/** Variante enregistrée pour une finition et la case « Édition 1 ». */
export function varianteChoisie(finition: Finition, editionUn: boolean): Variant {
  return editionUn ? 'firstEdition' : finition;
}
