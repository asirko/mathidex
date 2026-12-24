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

const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

/** Montant en euros, à la française : « 1 234,50 € ». */
export function formaterEuros(eur: number): string {
  return euros.format(eur);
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
    for (const v of versions) {
      const prix = prixAffiche(v);
      if (prix !== null && (prixMax === null || prix > prixMax)) prixMax = prix;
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
  return texte
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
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

export type Tri = 'prix' | 'recent' | 'nom';

export const TRIS: readonly Tri[] = ['prix', 'recent', 'nom'];

export const LIBELLES_TRI: Readonly<Record<Tri, string>> = {
  prix: 'Les plus chères',
  recent: 'Les plus récentes',
  nom: 'De A à Z',
};

const comparateurNom = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

function parNom(a: GroupeCarte, b: GroupeCarte): number {
  return (
    comparateurNom.compare(a.name, b.name) ||
    comparateurNom.compare(a.setId, b.setId) ||
    comparateurNom.compare(a.localId, b.localId) ||
    comparateurNom.compare(a.id, b.id)
  );
}

function parDate(a: GroupeCarte, b: GroupeCarte): number {
  return b.dernierAjout.getTime() - a.dernierAjout.getTime();
}

/**
 * Cartes triées, sans modifier la liste reçue. « Les plus chères » : prix unitaire de la
 * version la plus chère, décroissant, les cartes sans prix à la fin ; à prix égal, par nom.
 * « Les plus récentes » : ajout de version le plus récent d'abord.
 */
export function trier(cartes: readonly GroupeCarte[], tri: Tri): GroupeCarte[] {
  const copie = [...cartes];
  switch (tri) {
    case 'prix':
      return copie.sort((a, b) => {
        const pa = a.prixMax;
        const pb = b.prixMax;
        if (pa !== pb) {
          if (pa === null) return 1;
          if (pb === null) return -1;
          return pb - pa;
        }
        return parNom(a, b);
      });
    case 'recent':
      return copie.sort((a, b) => parDate(a, b) || parNom(a, b));
    case 'nom':
      return copie.sort(parNom);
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
