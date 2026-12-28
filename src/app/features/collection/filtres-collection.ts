/**
 * Filtres de la page collection (E6-09, ADR 0034) : par type, par variante, par rareté et
 * par extension, appliqués aux versions ; « en double » et plage de prix (E6-10, ADR 0035),
 * appliqués à la carte regroupée, comme la vignette les montre. Fonctions pures.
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
import { type GroupeCarte, normaliserRecherche } from './collection-vue';

/** Bornes d'une plage de prix, en euros ; `null` : pas de borne de ce côté. */
export interface PlagePrix {
  min: number | null;
  max: number | null;
}

export interface Filtres {
  types: readonly string[];
  variantes: readonly Variant[];
  raretes: readonly string[];
  /** Identifiants TCGdex des extensions (`sv03.5`). */
  extensions: readonly string[];
  /** Seulement les cartes possédées en deux exemplaires ou plus, toutes versions comprises. */
  doubles: boolean;
  /** Prix affiché de la carte (sa version la plus chère) ; `null` : tous les prix. */
  prix: PlagePrix | null;
}

export const AUCUN_FILTRE: Filtres = {
  types: [],
  variantes: [],
  raretes: [],
  extensions: [],
  doubles: false,
  prix: null,
};

/** Filtres à choix multiples, appliqués aux versions avant le regroupement. */
export type CleListe = 'types' | 'variantes' | 'raretes' | 'extensions';

/** Une extension connue de TCGdex, pour nommer et ordonner le filtre par extension. */
export interface ExtensionConnue {
  id: string;
  name: string;
}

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
  extensions: OptionFiltre[];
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
 * Extensions dans l'ordre de `connues` (celui de TCGdex, à peu près chronologique), une
 * extension inconnue après, par identifiant ; libellé : le nom TCGdex, à défaut l'identifiant.
 */
function optionsExtensions(
  compte: Map<string, number>,
  choisies: readonly string[],
  connues: readonly ExtensionConnue[],
): OptionFiltre[] {
  const ordre = connues.map((e) => e.id);
  const noms = new Map(connues.map((e) => [e.id, e.name]));
  return versOptions(compte, choisies, ordre).map((option) => ({
    ...option,
    libelle: noms.get(option.valeur) ?? option.valeur,
  }));
}

/**
 * Valeurs à proposer dans chaque filtre, d'après les cartes de la collection, plus celles
 * déjà choisies (une carte retirée ne doit pas laisser un filtre impossible à enlever).
 */
export function optionsFiltres(
  cartes: readonly CollectionCard[],
  filtres: Filtres = AUCUN_FILTRE,
  extensions: readonly ExtensionConnue[] = [],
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
    extensions: optionsExtensions(
      compterValeurs(cartes, (c) => [c.setId]),
      filtres.extensions,
      extensions,
    ),
  };
}

/**
 * Options dont le libellé ou la valeur (`sv03.5`) contient tous les mots tapés, sans tenir
 * compte des accents ni des majuscules ; rien de tapé : toutes.
 */
export function chercherOptions(
  options: readonly OptionFiltre[],
  recherche: string,
): OptionFiltre[] {
  const mots = normaliserRecherche(recherche).split(' ').filter(Boolean);
  return options.filter((option) => {
    const texte = normaliserRecherche(`${option.libelle} ${option.valeur}`);
    return mots.every((mot) => texte.includes(mot));
  });
}

/**
 * Versions qui passent les filtres à choix multiples (type, variante, rareté, extension) ;
 * sans filtre choisi, toutes. Doubles et prix se jugent après le regroupement :
 * voir `filtrerCartes`.
 */
/** Aucun filtre ne porte sur les versions : `appliquerFiltres` garderait tout. */
export function aucunFiltreDeVersion({ types, variantes, raretes, extensions }: Filtres): boolean {
  return (
    types.length === 0 && variantes.length === 0 && raretes.length === 0 && extensions.length === 0
  );
}

export function appliquerFiltres(
  cartes: readonly CollectionCard[],
  filtres: Filtres,
): CollectionCard[] {
  const { types, variantes, raretes, extensions } = filtres;
  return cartes.filter(
    (carte) =>
      (types.length === 0 || typesDe(carte).some((t) => types.includes(t))) &&
      (variantes.length === 0 || variantes.includes(carte.variant)) &&
      (raretes.length === 0 || raretes.includes(rareteDe(carte) ?? '')) &&
      (extensions.length === 0 || extensions.includes(carte.setId)),
  );
}

/** Le prix est-il dans la plage (bornes comprises) ? Une carte sans prix n'y est jamais. */
export function dansLaPlage(prix: number | null, plage: PlagePrix): boolean {
  if (prix === null) return false;
  return (plage.min === null || prix >= plage.min) && (plage.max === null || prix <= plage.max);
}

/**
 * Cartes regroupées qui passent « en double » et la plage de prix (ADR 0035) : on juge ce
 * que montre la vignette, ×N toutes versions comprises et prix de la version la plus chère,
 * après les filtres par version (avec « Reverse », la quantité et le prix de la reverse).
 */
export function filtrerCartes(cartes: readonly GroupeCarte[], filtres: Filtres): GroupeCarte[] {
  const { doubles, prix } = filtres;
  return cartes.filter(
    (carte) => (!doubles || carte.quantite >= 2) && (prix === null || dansLaPlage(carte.prixMax, prix)),
  );
}

/** Cartes possédées en deux exemplaires ou plus (nombre affiché à côté de « En double »). */
export function nombreDoubles(cartes: readonly GroupeCarte[]): number {
  return cartes.filter((c) => c.quantite >= 2).length;
}

/**
 * Crans du double curseur de prix, de 0 € au premier cran qui couvre la carte la plus chère.
 * Les prix vont de quelques centimes à des centaines d'euros : des crans de plus en plus
 * espacés (0,50 €, 1 €, 2 €, 5 €, 10 €…) rendent chaque bout du curseur utile. Aucun cran
 * sans carte à prix connu.
 */
export function cransPrix(prixMax: number | null): number[] {
  if (prixMax === null) return [];
  const crans = [0];
  for (let puissance = 1; ; puissance *= 10) {
    for (const facteur of [0.5, 1, 2]) {
      const cran = facteur * puissance;
      crans.push(cran);
      if (cran >= prixMax) return crans;
    }
  }
}

/**
 * Plage correspondant aux crans choisis : le premier cran ne borne pas par le bas, le dernier
 * pas par le haut ; les deux bouts : `null`, tous les prix.
 */
export function plageDesCrans(crans: readonly number[], debut: number, fin: number): PlagePrix | null {
  const [bas, haut] = debut <= fin ? [debut, fin] : [fin, debut];
  const min = bas <= 0 ? null : crans[bas];
  const max = haut >= crans.length - 1 ? null : crans[haut];
  return min === null && max === null ? null : { min, max };
}

/** Crans du curseur pour une plage : l'inverse de `plageDesCrans`, au cran le plus proche. */
export function cransDeLaPlage(crans: readonly number[], plage: PlagePrix | null): [number, number] {
  const dernier = crans.length - 1;
  const proche = (valeur: number) => {
    const i = crans.findIndex((c) => c >= valeur);
    return i === -1 ? dernier : i;
  };
  return [
    plage?.min == null ? 0 : proche(plage.min),
    plage?.max == null ? dernier : proche(plage.max),
  ];
}

const eurosEntiers = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});
const eurosCentimes = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

/** « 5 € », « 0,50 € » : sans centimes pour un montant rond. */
export function eurosCourts(eur: number): string {
  return (Number.isInteger(eur) ? eurosEntiers : eurosCentimes).format(eur);
}

/** « Tous les prix », « Jusqu’à 5 € », « À partir de 2 € », « De 1 € à 20 € ». */
export function libellePlagePrix(plage: PlagePrix | null): string {
  if (plage === null || (plage.min === null && plage.max === null)) return 'Tous les prix';
  if (plage.min === null) return `Jusqu’à ${eurosCourts(plage.max!)}`;
  if (plage.max === null) return `À partir de ${eurosCourts(plage.min)}`;
  return `De ${eurosCourts(plage.min)} à ${eurosCourts(plage.max)}`;
}

/** Nombre de filtres choisis (affiché sur le bouton « Filtres ») : chaque valeur compte 1. */
export function nombreFiltresActifs(filtres: Filtres): number {
  return (
    filtres.types.length +
    filtres.variantes.length +
    filtres.raretes.length +
    filtres.extensions.length +
    (filtres.doubles ? 1 : 0) +
    (filtres.prix ? 1 : 0)
  );
}

/** Un filtre choisi, montré en puce sous la barre de recherche pour l'enlever d'un geste. */
export type FiltreActif =
  | { cle: CleListe; valeur: string; libelle: string }
  | { cle: 'doubles' | 'prix'; libelle: string };

/**
 * Filtres choisis, dans l'ordre du volet, avec leur libellé : nom de l'extension, libellé de
 * la variante, plage de prix en mots.
 */
export function filtresActifs(
  filtres: Filtres,
  extensions: readonly ExtensionConnue[] = [],
): FiltreActif[] {
  const noms = new Map(extensions.map((e) => [e.id, e.name]));
  return [
    ...filtres.types.map((valeur) => ({ cle: 'types' as const, valeur, libelle: valeur })),
    ...filtres.extensions.map((valeur) => ({
      cle: 'extensions' as const,
      valeur,
      libelle: noms.get(valeur) ?? valeur,
    })),
    ...filtres.variantes.map((valeur) => ({
      cle: 'variantes' as const,
      valeur,
      libelle: LIBELLES_VARIANT[valeur],
    })),
    ...filtres.raretes.map((valeur) => ({ cle: 'raretes' as const, valeur, libelle: valeur })),
    ...(filtres.prix ? [{ cle: 'prix' as const, libelle: libellePlagePrix(filtres.prix) }] : []),
    ...(filtres.doubles ? [{ cle: 'doubles' as const, libelle: 'En double' }] : []),
  ];
}

/** Filtres sans celui de la puce touchée. */
export function retirerFiltre(filtres: Filtres, filtre: FiltreActif): Filtres {
  switch (filtre.cle) {
    case 'doubles':
      return { ...filtres, doubles: false };
    case 'prix':
      return { ...filtres, prix: null };
    default:
      return {
        ...filtres,
        [filtre.cle]: (filtres[filtre.cle] as readonly string[]).filter((v) => v !== filtre.valeur),
      };
  }
}

/** Ajoute la valeur si elle n'est pas choisie, l'enlève sinon. */
export function basculer<T>(liste: readonly T[], valeur: T): T[] {
  return liste.includes(valeur) ? liste.filter((v) => v !== valeur) : [...liste, valeur];
}

/** Cartes dont le type et la rareté n'ont pas encore été recopiés (ADR 0034). */
export function cartesSansDetails(cartes: readonly CollectionCard[]): number {
  return cartes.filter((c) => !c.details).length;
}
