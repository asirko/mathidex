/**
 * Calculs de la page collection (E6-04) : prix affiché, total, recherche et tri.
 * Fonctions pures.
 */

import { CollectionCard } from '../../data/cartes/collection-card.models';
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

/** Résumé d'une liste de cartes. */
export interface Resume {
  /** Somme des prix affichés × quantités, en euros ; les cartes sans prix comptent 0. */
  totalEur: number;
  /** Cartes différentes (documents). */
  differentes: number;
  /** Exemplaires, quantités comprises. */
  exemplaires: number;
  /** Cartes différentes sans prix connu. */
  sansPrix: number;
}

export function resumer(cartes: readonly CollectionCard[]): Resume {
  let centimes = 0;
  let exemplaires = 0;
  let sansPrix = 0;
  for (const carte of cartes) {
    const prix = prixAffiche(carte);
    exemplaires += carte.quantity;
    if (prix === null) sansPrix++;
    // En centimes, pour que 0,1 + 0,2 fasse bien 0,30 €.
    else centimes += Math.round(prix * 100) * carte.quantity;
  }
  return { totalEur: centimes / 100, differentes: cartes.length, exemplaires, sansPrix };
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
export function filtrer(cartes: readonly CollectionCard[], recherche: string): CollectionCard[] {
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

function parNom(a: CollectionCard, b: CollectionCard): number {
  return (
    comparateurNom.compare(a.name, b.name) ||
    comparateurNom.compare(a.setId, b.setId) ||
    comparateurNom.compare(a.localId, b.localId) ||
    comparateurNom.compare(a.variant, b.variant)
  );
}

function parDate(a: CollectionCard, b: CollectionCard): number {
  return b.addedAt.getTime() - a.addedAt.getTime();
}

/**
 * Cartes triées, sans modifier la liste reçue. « Les plus chères » : prix unitaire
 * affiché décroissant, les cartes sans prix à la fin ; à prix égal, par nom.
 */
export function trier(cartes: readonly CollectionCard[], tri: Tri): CollectionCard[] {
  const copie = [...cartes];
  switch (tri) {
    case 'prix':
      return copie.sort((a, b) => {
        const pa = prixAffiche(a);
        const pb = prixAffiche(b);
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
