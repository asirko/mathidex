/**
 * Calculs de la page collection (E6-04, E6-08) : regroupement des versions d'une carte,
 * prix affiché, total, recherche et tri. Fonctions pures.
 */

import { CollectionCard, VARIANTS } from '../../data/cartes/collection-card.models';
import { cardImageUrl } from '../../data/tcgdex/tcgdex-assets';

/** Prix unitaire affiché : le prix vérifié prime sur l'estimation ; `null` sans prix. */
export function prixAffiche(carte: CollectionCard): number | null {
  return carte.verifiedPrice?.eur ?? carte.estimatedPrice?.eur ?? null;
}

/**
 * Prix affiché approximatif (ADR 0053) : l'estimation d'une Édition 1, déduite des prix
 * américains. Un prix vérifié ne l'est jamais.
 */
export function estApproximatif(
  carte: Pick<CollectionCard, 'variant' | 'estimatedPrice' | 'verifiedPrice'>,
): boolean {
  return carte.variant === 'firstEdition' && !carte.verifiedPrice && carte.estimatedPrice !== null;
}

const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

/** Montant en euros, à la française : « 1 234,50 € ». */
export function formaterEuros(eur: number): string {
  return euros.format(eur);
}

/** Montant précédé de « ≈ » quand il est approximatif : « ≈ 124,11 € ». */
export function formaterPrix(eur: number, approximatif: boolean): string {
  return approximatif ? `≈ ${formaterEuros(eur)}` : formaterEuros(eur);
}

/** « 1 carte », « 3 cartes » : nombre suivi du mot, au pluriel au-delà de 1. */
export function compter(n: number, singulier: string, pluriel = `${singulier}s`): string {
  return `${n} ${n > 1 ? pluriel : singulier}`;
}

/**
 * Une carte de la collection et toutes ses versions possédées (ADR 0032) : un document
 * Firestore par version, regroupés par `tcgdexId`.
 */
export interface GroupeCarte {
  /** Le `tcgdexId` commun aux versions. */
  id: string;
  name: string;
  setId: string;
  localId: string;
  imageUrl: string;
  /** Les versions possédées, dans l'ordre de `VARIANTS`. */
  versions: CollectionCard[];
  /** Exemplaires, toutes versions comprises. */
  quantite: number;
  /** Prix unitaire affiché de la version la plus chère ; `null` si aucune n'a de prix. */
  prixMax: number | null;
  /** `prixMax` est l'estimation approximative d'une Édition 1 (ADR 0053). */
  prixMaxApproximatif: boolean;
  /** Ajout de version le plus récent. */
  dernierAjout: Date;
  /** Première version ajoutée. */
  premierAjout: Date;
}

/** Regroupe les versions d'une même carte, dans l'ordre où chaque carte apparaît. */
export function regrouperParCarte(cartes: readonly CollectionCard[]): GroupeCarte[] {
  const parId = new Map<string, CollectionCard[]>();
  for (const carte of cartes) {
    const versions = parId.get(carte.tcgdexId);
    if (versions) versions.push(carte);
    else parId.set(carte.tcgdexId, [carte]);
  }
  return [...parId.entries()].map(([id, liste]) => {
    const versions = [...liste].sort(
      (a, b) => VARIANTS.indexOf(a.variant) - VARIANTS.indexOf(b.variant),
    );
    const premiere = versions[0];
    let prixMax: number | null = null;
    let prixMaxApproximatif = false;
    for (const v of versions) {
      const prix = prixAffiche(v);
      if (prix !== null && (prixMax === null || prix > prixMax)) {
        prixMax = prix;
        prixMaxApproximatif = estApproximatif(v);
      }
    }
    const dates = versions.map((v) => v.addedAt.getTime());
    return {
      id,
      name: premiere.name,
      setId: premiere.setId,
      localId: premiere.localId,
      imageUrl: versions.find((v) => v.imageUrl.trim() !== '')?.imageUrl ?? '',
      versions,
      quantite: versions.reduce((n, v) => n + v.quantity, 0),
      prixMax,
      prixMaxApproximatif,
      dernierAjout: new Date(Math.max(...dates)),
      premierAjout: new Date(Math.min(...dates)),
    };
  });
}

/**
 * Valeur de versions : somme des prix affichés × quantités, en euros, au centime près
 * (0,1 + 0,2 fait bien 0,30 €) ; les versions sans prix comptent 0.
 */
export function valeurTotale(cartes: readonly CollectionCard[]): number {
  let centimes = 0;
  for (const carte of cartes) {
    const prix = prixAffiche(carte);
    if (prix !== null) centimes += Math.round(prix * 100) * carte.quantity;
  }
  return centimes / 100;
}

/** Résumé d'une liste de cartes. */
export interface Resume {
  /** Somme des prix affichés × quantités, en euros ; les versions sans prix comptent 0. */
  totalEur: number;
  /** Cartes différentes (versions regroupées). */
  differentes: number;
  /** Exemplaires, quantités comprises. */
  exemplaires: number;
  /** Versions sans prix connu. */
  sansPrix: number;
}

export function resumer(cartes: readonly CollectionCard[]): Resume {
  return {
    totalEur: valeurTotale(cartes),
    differentes: new Set(cartes.map((c) => c.tcgdexId)).size,
    exemplaires: cartes.reduce((n, c) => n + c.quantity, 0),
    sansPrix: cartes.filter((c) => prixAffiche(c) === null).length,
  };
}

/** Minuscules, sans accents, espaces réduits : « Méga-Dracaufeu » → « mega-dracaufeu ». */
export function normaliserRecherche(texte: string): string {
  return texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Cartes qui correspondent à la recherche : chaque mot doit se trouver dans le nom, ou
 * être le numéro de la carte (« 25 » trouve la carte n° 025). Recherche vide : tout.
 */
export function filtrer(cartes: readonly GroupeCarte[], recherche: string): GroupeCarte[] {
  const mots = normaliserRecherche(recherche).split(' ').filter(Boolean);
  if (mots.length === 0) return [...cartes];
  return cartes.filter((carte) => {
    const nom = normaliserRecherche(carte.name);
    const numero = normaliserRecherche(carte.localId);
    return mots.every((mot) => nom.includes(mot) || memeNumero(numero, mot));
  });
}

/** « 25 », « 025 » et « 025/165 » désignent le numéro « 025 » ; « tg05 » le numéro « TG05 ». */
function memeNumero(numero: string, mot: string): boolean {
  const saisi = mot.split('/')[0];
  if (!saisi) return false;
  if (saisi === numero) return true;
  return /^\d+$/.test(saisi) && /^\d+$/.test(numero) && Number(saisi) === Number(numero);
}

/** Ce sur quoi porte le tri (E6-10, ADR 0035). */
export type CritereTri = 'prix' | 'recent' | 'nom' | 'quantite';

/** `desc` : du plus grand au plus petit (le plus cher, le plus récent, Z, le plus nombreux). */
export type SensTri = 'asc' | 'desc';

/** Un tri : un critère et un sens. */
export interface Tri {
  critere: CritereTri;
  sens: SensTri;
}

export const CRITERES_TRI: readonly CritereTri[] = ['prix', 'recent', 'nom', 'quantite'];

/** Tri à l'arrivée sur la page : les plus chères d'abord. */
export const TRI_PAR_DEFAUT: Tri = { critere: 'prix', sens: 'desc' };

export const LIBELLES_CRITERE: Readonly<Record<CritereTri, string>> = {
  prix: 'Prix',
  recent: 'Date d’ajout',
  nom: 'Nom',
  quantite: 'Quantité',
};

/** Le sens dit avec des mots, propres à chaque critère : plus parlant qu'une flèche. */
export const LIBELLES_SENS: Readonly<Record<CritereTri, Readonly<Record<SensTri, string>>>> = {
  prix: { desc: 'Les plus chères', asc: 'Les moins chères' },
  recent: { desc: 'Les plus récentes', asc: 'Les plus anciennes' },
  nom: { asc: 'De A à Z', desc: 'De Z à A' },
  quantite: { desc: 'Les plus nombreuses', asc: 'Les moins nombreuses' },
};

/** Les deux sens d'un critère, celui qu'on attend le plus souvent en premier. */
export const SENS_DU_CRITERE: Readonly<Record<CritereTri, readonly SensTri[]>> = {
  prix: ['desc', 'asc'],
  recent: ['desc', 'asc'],
  nom: ['asc', 'desc'],
  quantite: ['desc', 'asc'],
};

/** « Les plus chères », « De Z à A »… */
export function libelleTri(tri: Tri): string {
  return LIBELLES_SENS[tri.critere][tri.sens];
}

const comparateurNom = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

function parNomFrancais(a: GroupeCarte, b: GroupeCarte): number {
  return (
    comparateurNom.compare(a.name, b.name) ||
    comparateurNom.compare(a.setId, b.setId) ||
    comparateurNom.compare(a.localId, b.localId) ||
    comparateurNom.compare(a.id, b.id)
  );
}

/**
 * Rang de chaque carte (par `id`) dans l'ordre par nom : le tri par nom de toute la liste,
 * fait une fois et réutilisé quand seules la recherche ou les filtres changent (ADR 0049,
 * D). Valable pour toute partie de la liste, et pour les mêmes cartes regroupées après un
 * filtre par version.
 */
export function rangsParNom(cartes: readonly GroupeCarte[]): Map<string, number> {
  const rangs = new Map<string, number>();
  [...cartes].sort(parNomFrancais).forEach((carte, i) => rangs.set(carte.id, i));
  return rangs;
}

/**
 * Cartes triées, sans modifier la liste reçue (E6-10, ADR 0035).
 * - Prix : prix unitaire de la version la plus chère ; les cartes sans prix restent à la
 *   fin dans les deux sens.
 * - Date d'ajout : ajout de version le plus récent.
 * - Quantité : exemplaires, toutes versions comprises.
 * - Nom : ordre français, puis extension et numéro ; `desc` le renverse entièrement.
 * À valeur égale, par nom de A à Z, quel que soit le sens.
 */
export function trier(
  cartes: readonly GroupeCarte[],
  tri: Tri,
  rangs?: ReadonlyMap<string, number>,
): GroupeCarte[] {
  const signe = tri.sens === 'asc' ? 1 : -1;
  // Avec les rangs, le nom se compare en entiers ; sans eux, par le comparateur français
  // (moins cher quand le nom ne sert qu'à départager des égalités).
  const parNom = rangs
    ? (a: GroupeCarte, b: GroupeCarte) => (rangs.get(a.id) ?? 0) - (rangs.get(b.id) ?? 0)
    : parNomFrancais;
  const copie = [...cartes];
  switch (tri.critere) {
    case 'prix':
      return copie.sort((a, b) => {
        const pa = a.prixMax;
        const pb = b.prixMax;
        if (pa !== pb) {
          if (pa === null) return 1;
          if (pb === null) return -1;
          return signe * (pa - pb);
        }
        return parNom(a, b);
      });
    case 'recent':
      return copie.sort(
        (a, b) => signe * (a.dernierAjout.getTime() - b.dernierAjout.getTime()) || parNom(a, b),
      );
    case 'quantite':
      return copie.sort((a, b) => signe * (a.quantite - b.quantite) || parNom(a, b));
    case 'nom':
      return copie.sort((a, b) => signe * parNom(a, b));
  }
}

/**
 * Image d'une vignette, en petite taille (245 × 337 px). `imageUrl` peut être l'URL de
 * base TCGdex ou une URL complète (`…/high.webp`) ; `null` si la carte n'a pas d'image.
 */
export function urlVignette(imageUrl: string): string | null {
  const url = imageUrl.trim();
  if (!url) return null;
  const complete = /\/(high|low)\.(webp|png|jpg)$/.exec(url);
  if (complete) return url.slice(0, complete.index) + `/low.${complete[2]}`;
  if (/\.(webp|png|jpe?g)$/i.test(url)) return url;
  return cardImageUrl(url, 'low') ?? null;
}
