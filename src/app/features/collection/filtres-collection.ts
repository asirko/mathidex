/**
 * Filtres de la page collection (E6-09, ADR 0034) : par type, par variante et par rareté.
 * Fonctions pures.
 *
 * Les valeurs proposées sont celles des cartes de la collection, pas toutes celles de
 * TCGdex. Dans un même filtre, une carte passe si elle a l'une des valeurs choisies
 * (« Feu ou Eau ») ; entre deux filtres, elle doit passer les deux (« Feu et Holo »).
 * Une carte dont les détails n'ont pas encore été recopiés ne passe pas un filtre par type
 * ou par rareté.
 */

import {
  CollectionCard,
  LIBELLES_VARIANT,
  VARIANTS,
  Variant,
} from '../../data/cartes/collection-card.models';

export interface Filtres {
  types: readonly string[];
  variantes: readonly Variant[];
  raretes: readonly string[];
}

export const AUCUN_FILTRE: Filtres = { types: [], variantes: [], raretes: [] };

/** Une valeur proposée dans un filtre, avec le nombre de cartes qui l'ont. */
export interface OptionFiltre<T extends string = string> {
  valeur: T;
  libelle: string;
  nombre: number;
}

export interface OptionsFiltres {
  types: OptionFiltre[];
  variantes: OptionFiltre<Variant>[];
  raretes: OptionFiltre[];
}

/** Types TCGdex dans l'ordre habituel des énergies ; un type inconnu vient après. */
export const ORDRE_TYPES: readonly string[] = [
  'Plante',
  'Feu',
  'Eau',
  'Électrique',
  'Psy',
  'Combat',
  'Obscurité',
  'Métal',
  'Fée',
  'Dragon',
  'Incolore',
];

/**
 * Raretés TCGdex françaises, de la plus courante à la plus rare, toutes époques mêlées.
 * Une rareté absente de la liste vient après, par ordre alphabétique.
 */
export const ORDRE_RARETES: readonly string[] = [
  'Commune',
  'Peu Commune',
  'Rare',
  'Holo Rare',
  'Rare Holo',
  'Double rare',
  'Holo Rare V',
  'Holo Rare VMAX',
  'Holo Rare VSTAR',
  'Ultra Rare',
  'Illustration rare',
  'Shiny rare',
  'Illustration spéciale rare',
  'Hyper rare',
  'Méga Hyper Rare',
  'Promo',
  'Sans Rareté',
];

const comparateur = new Intl.Collator('fr', { sensitivity: 'base' });

/** Compare selon `ordre`, les valeurs hors de `ordre` à la fin par ordre alphabétique. */
function selonOrdre(ordre: readonly string[]): (a: string, b: string) => number {
  return (a, b) => {
    const ia = ordre.indexOf(a);
    const ib = ordre.indexOf(b);
    if (ia !== -1 || ib !== -1) {
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    }
    return comparateur.compare(a, b);
  };
}

/**
 * Compte les cartes de chaque valeur. Une carte compte une fois, même possédée en plusieurs
 * versions (un document par version, ADR 0032) : on compte les `tcgdexId` distincts.
 */
function compterValeurs(
  cartes: readonly CollectionCard[],
  valeurs: (carte: CollectionCard) => readonly string[],
): Map<string, number> {
  const ids = new Map<string, Set<string>>();
  for (const carte of cartes) {
    for (const valeur of valeurs(carte)) {
      const deLaValeur = ids.get(valeur) ?? new Set<string>();
      deLaValeur.add(carte.tcgdexId);
      ids.set(valeur, deLaValeur);
    }
  }
  return new Map([...ids].map(([valeur, cartesDeLaValeur]) => [valeur, cartesDeLaValeur.size]));
}

/** Options triées ; une valeur choisie reste proposée, même sans carte, pour l'enlever. */
function versOptions(
  compte: Map<string, number>,
  choisies: readonly string[],
  ordre: readonly string[],
): OptionFiltre[] {
  return [...new Set([...compte.keys(), ...choisies])]
    .sort(selonOrdre(ordre))
    .map((valeur) => ({ valeur, libelle: valeur, nombre: compte.get(valeur) ?? 0 }));
}

function typesDe(carte: CollectionCard): readonly string[] {
  return carte.details?.types ?? [];
}

function rareteDe(carte: CollectionCard): string | null {
  return carte.details?.rarity ?? null;
}

/**
 * Valeurs à proposer dans chaque filtre, d'après les cartes de la collection, plus celles
 * déjà choisies (une carte retirée ne doit pas laisser un filtre impossible à enlever).
 */
export function optionsFiltres(
  cartes: readonly CollectionCard[],
  filtres: Filtres = AUCUN_FILTRE,
): OptionsFiltres {
  const variantes = compterValeurs(cartes, (c) => [c.variant]);
  return {
    types: versOptions(compterValeurs(cartes, typesDe), filtres.types, ORDRE_TYPES),
    variantes: VARIANTS.filter((v) => variantes.has(v) || filtres.variantes.includes(v)).map(
      (v) => ({
        valeur: v,
        libelle: LIBELLES_VARIANT[v],
        nombre: variantes.get(v) ?? 0,
      }),
    ),
    raretes: versOptions(
      compterValeurs(cartes, (c) => {
        const rarete = rareteDe(c);
        return rarete ? [rarete] : [];
      }),
      filtres.raretes,
      ORDRE_RARETES,
    ),
  };
}

/** Cartes qui passent tous les filtres ; sans filtre choisi, toutes. */
export function appliquerFiltres(
  cartes: readonly CollectionCard[],
  filtres: Filtres,
): CollectionCard[] {
  const { types, variantes, raretes } = filtres;
  return cartes.filter(
    (carte) =>
      (types.length === 0 || typesDe(carte).some((t) => types.includes(t))) &&
      (variantes.length === 0 || variantes.includes(carte.variant)) &&
      (raretes.length === 0 || raretes.includes(rareteDe(carte) ?? '')),
  );
}

/** Nombre de valeurs choisies, tous filtres confondus (affiché sur le bouton « Filtres »). */
export function nombreFiltresActifs(filtres: Filtres): number {
  return filtres.types.length + filtres.variantes.length + filtres.raretes.length;
}

/** Ajoute la valeur si elle n'est pas choisie, l'enlève sinon. */
export function basculer<T>(liste: readonly T[], valeur: T): T[] {
  return liste.includes(valeur) ? liste.filter((v) => v !== valeur) : [...liste, valeur];
}

/** Cartes dont le type et la rareté n'ont pas encore été recopiés (ADR 0034). */
export function cartesSansDetails(cartes: readonly CollectionCard[]): number {
  return cartes.filter((c) => !c.details).length;
}
