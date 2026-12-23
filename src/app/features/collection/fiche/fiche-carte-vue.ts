/**
 * Calculs de la fiche carte (E6-05) : textes, rang de prix, historique, variantes
 * proposées. Fonctions pures.
 */

import {
  CONDITIONS,
  CollectionCard,
  Condition,
  LIBELLES_VARIANT,
  VARIANTS,
  Variant,
} from '../../../data/cartes/collection-card.models';
import { TcgdexVariants } from '../../../data/tcgdex/tcgdex.models';
import { compter, formaterEuros, prixAffiche, urlVignette } from '../collection-vue';

const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

/**
 * Date à la française, sans l'année si c'est celle de `maintenant` : « 1er décembre »,
 * « 15 décembre 2025 ». Jour du calendrier local de la tablette.
 */
export function formaterDate(date: Date, maintenant: Date): string {
  const jour = date.getDate() === 1 ? '1er' : String(date.getDate());
  const texte = `${jour} ${MOIS[date.getMonth()]}`;
  return date.getFullYear() === maintenant.getFullYear() ? texte : `${texte} ${date.getFullYear()}`;
}

/** Date complète : « 15 décembre 2026 ». */
export function formaterDateLongue(date: Date): string {
  const jour = date.getDate() === 1 ? '1er' : String(date.getDate());
  return `${jour} ${MOIS[date.getMonth()]} ${date.getFullYear()}`;
}

/** Bloc « Elle vaut » : montant affiché et d'où il vient. */
export interface PrixFiche {
  /** Montant unitaire formaté, ou `null` sans prix connu. */
  montant: string | null;
  source: string;
}

/** Le prix vérifié prime sur l'estimation (comme sur la page collection). */
export function prixFiche(carte: CollectionCard, maintenant: Date): PrixFiche {
  if (carte.verifiedPrice) {
    return {
      montant: formaterEuros(carte.verifiedPrice.eur),
      source: `Prix vérifié le ${formaterDate(carte.verifiedPrice.verifiedAt, maintenant)}`,
    };
  }
  if (carte.estimatedPrice) {
    return {
      montant: formaterEuros(carte.estimatedPrice.eur),
      source: `Prix moyen sur Cardmarket, relevé le ${formaterDate(carte.estimatedPrice.fetchedAt, maintenant)}`,
    };
  }
  return { montant: null, source: 'Cardmarket n’a pas encore de prix pour cette carte.' };
}

/** Ligne de l'historique des prix. */
export interface LignePrix {
  date: string;
  montant: string;
}

/** Nombre de changements de prix montrés sur la fiche. */
export const LIGNES_HISTORIQUE = 5;

/** Derniers changements de prix, du plus récent au plus ancien. */
export function historiqueFiche(carte: CollectionCard, maintenant: Date): LignePrix[] {
  return carte.priceHistory
    .slice(-LIGNES_HISTORIQUE)
    .reverse()
    .map((p) => ({ date: formaterDate(p.date, maintenant), montant: formaterEuros(p.eur) }));
}

/**
 * Rang de la carte parmi les cartes de la collection qui ont un prix, au prix unitaire
 * affiché : 1 pour la plus chère, à égalité avec celles du même prix. `null` sans prix.
 */
export function rangPrix(carte: CollectionCard, cartes: readonly CollectionCard[]): number | null {
  const prix = prixAffiche(carte);
  if (prix === null) return null;
  const plusCheres = cartes.filter((c) => {
    const p = prixAffiche(c);
    return c.id !== carte.id && p !== null && p > prix;
  }).length;
  return plusCheres + 1;
}

/** « la plus chère », « la 2e plus chère » ; `null` au-delà du top 10 ou sans rang. */
export function texteRang(rang: number | null): string | null {
  if (rang === null || rang > 10) return null;
  return rang === 1 ? 'la plus chère' : `la ${rang}e plus chère`;
}

/**
 * Variantes proposées pour la carte : celles que TCGdex connaît pour elle, plus sa
 * variante actuelle ; toutes quand TCGdex n'est pas disponible. Dans l'ordre de `VARIANTS`.
 */
export function variantesProposees(
  carte: Pick<CollectionCard, 'variant'>,
  tcgdex: TcgdexVariants | undefined,
): Variant[] {
  if (!tcgdex) return [...VARIANTS];
  return VARIANTS.filter((v) => v === carte.variant || tcgdex[v]);
}

/**
 * États proposés à l'enfant (ADR 0019 : sept, c'est beaucoup). Les quatre plus courants
 * pour une carte d'enfant sont d'abord montrés ; les autres apparaissent sur demande, ou
 * d'emblée si la carte en a un.
 */
export const CONDITIONS_COURANTES: readonly Condition[] = ['mint', 'nearMint', 'good', 'played'];

export function conditionsProposees(condition: Condition | undefined, toutes: boolean): Condition[] {
  if (toutes || (condition !== undefined && !CONDITIONS_COURANTES.includes(condition))) {
    return [...CONDITIONS];
  }
  return [...CONDITIONS_COURANTES];
}

/** Textes de la confirmation de suppression, pour un enfant. */
export interface TexteConfirmation {
  titre: string;
  texte: string;
  confirmer: string;
  annuler: string;
}

export function texteSuppression(carte: Pick<CollectionCard, 'name' | 'quantity'>): TexteConfirmation {
  const exemplaires =
    carte.quantity > 1
      ? `Tes ${carte.quantity} exemplaires disparaîtront de ta collection.`
      : 'Elle disparaîtra de ta collection.';
  return {
    titre: `Retirer ${carte.name} ?`,
    texte: `${exemplaires} Les cartes en papier, elles, ne bougent pas !`,
    confirmer: 'Oui, la retirer',
    annuler: 'Non, la garder',
  };
}

/** Confirmation quand la nouvelle variante est déjà dans la collection. */
export function texteFusion(
  carte: Pick<CollectionCard, 'name' | 'quantity'>,
  existante: Pick<CollectionCard, 'quantity' | 'variant'>,
): TexteConfirmation {
  const version = LIBELLES_VARIANT[existante.variant];
  const total = existante.quantity + carte.quantity;
  return {
    titre: `Tu as déjà ${carte.name} en ${version}`,
    texte: `On les range ensemble ? Tu auras alors ${compter(total, 'exemplaire')} en ${version}.`,
    confirmer: 'Oui, les ranger ensemble',
    annuler: 'Non, annuler',
  };
}

/** Image de la fiche, en grande taille (600 × 825 px) ; `null` si la carte n'en a pas. */
export function urlImageFiche(imageUrl: string): string | null {
  return urlVignette(imageUrl)?.replace(/\/low\.(webp|png|jpg)$/, '/high.$1') ?? null;
}

/**
 * Numéro imprimé : « n° 199/165 » pour un numéro en chiffres quand le nombre officiel de
 * cartes de l'extension est connu, sinon « n° TG05 ».
 */
export function numeroImprime(localId: string, officiel: number | undefined): string {
  return officiel && /^\d+$/.test(localId) ? `n° ${localId}/${officiel}` : `n° ${localId}`;
}
