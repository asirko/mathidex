/**
 * Calculs de la vue « séries » (E6-07) : progression de la collection par bloc et par
 * extension, cartes manquantes d'une extension. Fonctions pures.
 *
 * Vocabulaire : un « bloc » est une série TCGdex (« Écarlate et Violet ») ; une
 * « extension » (appelée « série » à l'écran, comme dans les maquettes D-02) est un set
 * TCGdex (« 151 »).
 */

import { CollectionCard } from '../../data/cartes/collection-card.models';
import { TcgdexSerieSummary, TcgdexSet, TcgdexSetSummary } from '../../data/tcgdex/tcgdex.models';
import { resumer, urlVignette } from '../collection/collection-vue';

/** Série TCGdex « TCG Pocket » : jeu mobile, sans cartes physiques à collectionner. */
export const SERIE_POCKET = 'tcgp';

/** Bloc des extensions dont TCGdex ne donne pas la série. */
export const BLOC_AUTRES: TcgdexSerieSummary = { id: '', name: 'Autres extensions' };

export interface Progression {
  /** Cartes différentes possédées parmi celles qui comptent. */
  possedees: number;
  /** Cartes à réunir pour compléter. */
  total: number;
  manquantes: number;
  /** De 0 à 100, arrondi à l'inférieur : 100 seulement si c'est complet. */
  pourcentage: number;
  complete: boolean;
}

export function progression(possedees: number, total: number): Progression {
  const p = Math.max(0, Math.min(possedees, total));
  return {
    possedees: p,
    total,
    manquantes: total - p,
    pourcentage: total > 0 ? Math.floor((100 * p) / total) : 0,
    complete: total > 0 && p === total,
  };
}

/** Nombre de cartes qui comptent pour compléter l'extension : les officielles. */
export function totalACompleter(set: Pick<TcgdexSetSummary, 'cardCount'>): number {
  return set.cardCount.official || set.cardCount.total;
}

/**
 * Nombre de cartes spéciales d'après le résumé TCGdex : celles après le total imprimé
 * (ADR 0041). Aucune quand le nombre officiel est inconnu : tout compte alors comme officiel.
 */
export function totalSpeciales(set: Pick<TcgdexSetSummary, 'cardCount'>): number {
  const { official, total } = set.cardCount;
  return official > 0 ? Math.max(0, total - official) : 0;
}

/** Tout est réuni : les officielles, et les spéciales s'il y en a. */
export function toutReuni(officielles: Progression, speciales: Progression): boolean {
  return officielles.complete && (speciales.total === 0 || speciales.complete);
}

/** Une ligne de progression : cartes, puis cartes spéciales, au même format (ADR 0041). */
export interface LigneProgression {
  libelle: string;
  progression: Progression;
  /** « Il t'en manque 162 », ou « Complète ! ». */
  manque: string;
}

/** Lignes à afficher : les cartes, puis les spéciales si l'extension en a. */
export function lignesProgression(
  officielles: Progression,
  speciales: Progression,
): LigneProgression[] {
  const ligne = (libelle: string, progression: Progression): LigneProgression => ({
    libelle,
    progression,
    manque: progression.complete ? 'Complète !' : `Il t'en manque ${progression.manquantes}`,
  });
  return [
    ligne('Cartes', officielles),
    ...(speciales.total > 0 ? [ligne('Cartes spéciales', speciales)] : []),
  ];
}

/**
 * Une carte compte pour compléter l'extension si son numéro est entre 1 et le nombre de
 * cartes officielles (« 165 » dans « 151/165 »). Les autres (« 199/165 », « TG05 ») sont des
 * cartes spéciales. Sans nombre officiel connu (0), toutes comptent.
 */
export function estOfficielle(localId: string, officielles: number): boolean {
  if (officielles <= 0) return true;
  if (!/^\d+$/.test(localId.trim())) return false;
  const n = Number(localId);
  return n >= 1 && n <= officielles;
}

function cartesDe(cartes: readonly CollectionCard[], setId: string): CollectionCard[] {
  return cartes.filter((c) => c.setId === setId);
}

/** Lignes de la collection rangées par extension (`setId`). */
export type LignesParExtension = ReadonlyMap<string, readonly CollectionCard[]>;

/**
 * Range les lignes par extension, en un seul parcours (ADR 0049, C) : la liste des séries
 * lit ensuite les lignes de chaque extension sans reparcourir toute la collection.
 */
export function parExtension(cartes: readonly CollectionCard[]): LignesParExtension {
  const index = new Map<string, CollectionCard[]>();
  for (const carte of cartes) {
    const lignes = index.get(carte.setId);
    if (lignes) lignes.push(carte);
    else index.set(carte.setId, [carte]);
  }
  return index;
}

/** Ids TCGdex des cartes officielles possédées : les variantes ne comptent qu'une fois. */
function officiellesPossedees(cartes: readonly CollectionCard[], officielles: number): Set<string> {
  return new Set(
    cartes.filter((c) => estOfficielle(c.localId, officielles)).map((c) => c.tcgdexId),
  );
}

/** Ids TCGdex des cartes spéciales possédées, une fois chacune. */
function specialesPossedees(cartes: readonly CollectionCard[], officielles: number): Set<string> {
  return new Set(
    cartes.filter((c) => !estOfficielle(c.localId, officielles)).map((c) => c.tcgdexId),
  );
}

/** Une extension dans la liste des séries. */
export interface ExtensionVue {
  id: string;
  nom: string;
  progression: Progression;
  /** Cartes spéciales (après le total imprimé), comptées à part (ADR 0041). */
  speciales: Progression;
  /** Cartes différentes possédées, spéciales comprises. */
  differentes: number;
  /** Valeur des cartes possédées de l'extension (prix affiché × quantité). */
  valeurEur: number;
}

export function vueExtension(set: TcgdexSetSummary, cartes: readonly CollectionCard[]): ExtensionVue {
  return vueDesLignes(set, cartesDe(cartes, set.id));
}

/** Vue d'une extension d'après ses seules lignes (`siennes`, toutes de `set`). */
function vueDesLignes(set: TcgdexSetSummary, siennes: readonly CollectionCard[]): ExtensionVue {
  const officielles = set.cardCount.official;
  return {
    id: set.id,
    nom: set.name,
    progression: progression(
      officiellesPossedees(siennes, officielles).size,
      totalACompleter(set),
    ),
    speciales: progression(specialesPossedees(siennes, officielles).size, totalSpeciales(set)),
    differentes: new Set(siennes.map((c) => c.tcgdexId)).size,
    valeurEur: resumer(siennes).totalEur,
  };
}

/** Un bloc et ses extensions, de la plus ancienne à la plus récente. */
export interface BlocSource {
  id: string;
  nom: string;
  extensions: TcgdexSetSummary[];
}

export interface BlocVue {
  id: string;
  nom: string;
  extensions: ExtensionVue[];
  /** Cumul des extensions affichées. */
  progression: Progression;
}

/** « Commencées » : les extensions dont on a au moins une carte ; « Toutes » : tout. */
export type FiltreSeries = 'commencees' | 'toutes';

export const FILTRES_SERIES: readonly FiltreSeries[] = ['commencees', 'toutes'];

export const LIBELLES_FILTRE_SERIES: Readonly<Record<FiltreSeries, string>> = {
  commencees: 'Commencées',
  toutes: 'Toutes les séries',
};

/**
 * Blocs à afficher, du plus récent au plus ancien (`blocs` arrive du plus ancien au plus
 * récent, comme chez TCGdex). Dans un bloc, les extensions les plus avancées d'abord
 * (maquette D-02), puis les plus récentes. Les blocs sans extension à montrer disparaissent.
 * `cartes` : la collection, ou ses lignes déjà rangées par extension (`parExtension`) ;
 * le coût suit alors le nombre de lignes, et non extensions × lignes.
 */
export function vueBlocs(
  blocs: readonly BlocSource[],
  cartes: readonly CollectionCard[] | LignesParExtension,
  filtre: FiltreSeries,
): BlocVue[] {
  const index = Array.isArray(cartes) ? parExtension(cartes) : (cartes as LignesParExtension);
  const vueDe = (set: TcgdexSetSummary) => vueDesLignes(set, index.get(set.id) ?? []);
  return blocs
    .map((bloc): BlocVue => {
      const extensions = bloc.extensions
        .map((set, rang) => ({ vue: vueDe(set), rang }))
        .filter(({ vue }) => filtre === 'toutes' || vue.differentes > 0)
        .sort(
          (a, b) =>
            b.vue.progression.pourcentage - a.vue.progression.pourcentage ||
            b.vue.progression.possedees - a.vue.progression.possedees ||
            b.rang - a.rang,
        )
        .map(({ vue }) => vue);
      return {
        id: bloc.id,
        nom: bloc.nom,
        extensions,
        progression: progression(
          somme(extensions, (e) => e.progression.possedees),
          somme(extensions, (e) => e.progression.total),
        ),
      };
    })
    .filter((bloc) => bloc.extensions.length > 0)
    .reverse();
}

function somme<T>(liste: readonly T[], valeur: (element: T) => number): number {
  return liste.reduce((total, element) => total + valeur(element), 0);
}

/** Extensions distinctes de la collection, dans l'ordre de leur première carte. */
export function extensionsPossedees(cartes: readonly CollectionCard[]): string[] {
  return [...new Set(cartes.map((c) => c.setId))];
}

/**
 * Range des extensions détaillées (`getSet`, qui donne leur série) dans leurs blocs, dans
 * l'ordre des séries TCGdex. Une extension sans série connue va dans `BLOC_AUTRES`, placé
 * en premier (donc affiché en dernier). L'ordre des extensions d'un bloc suit `sets`.
 */
export function blocsDesExtensions(
  series: readonly TcgdexSerieSummary[],
  sets: readonly TcgdexSet[],
): BlocSource[] {
  const connues = new Set(series.map((s) => s.id));
  const ordre = [BLOC_AUTRES, ...series];
  return ordre.map((serie) => ({
    id: serie.id,
    nom: serie.name,
    extensions: sets.filter((set) =>
      serie === BLOC_AUTRES
        ? !set.serie || !connues.has(set.serie.id)
        : set.serie?.id === serie.id,
    ),
  }));
}

/** Une case de la grille d'une extension. */
export interface Emplacement {
  /** Id TCGdex de la carte. */
  id: string;
  nom: string;
  /** « 006/165 » pour une officielle, le numéro seul pour une spéciale. */
  numero: string;
  possedee: boolean;
  /** Exemplaires possédés, toutes variantes confondues. */
  quantite: number;
  /** Image en petite taille de la carte possédée ; `null` pour une manquante. */
  image: string | null;
}

export interface DetailExtension {
  progression: Progression;
  /** Progression des cartes spéciales, à part (ADR 0041). */
  progressionSpeciales: Progression;
  valeurEur: number;
  /** Toutes les cartes qui comptent, dans l'ordre de l'extension. */
  officielles: Emplacement[];
  /** Toutes les cartes spéciales, possédées ou manquantes, dans l'ordre de l'extension. */
  speciales: Emplacement[];
}

/**
 * Grille d'une extension : ses cartes officielles, puis ses cartes spéciales, possédées
 * ou manquantes. Une carte de la collection absente de la liste TCGdex est
 * ajoutée à la fin de la grille qui lui revient.
 */
export function detailExtension(set: TcgdexSet, cartes: readonly CollectionCard[]): DetailExtension {
  const siennes = cartesDe(cartes, set.id);
  const officielles = set.cardCount.official;
  const parId = new Map<string, CollectionCard[]>();
  for (const carte of siennes) {
    parId.set(carte.tcgdexId, [...(parId.get(carte.tcgdexId) ?? []), carte]);
  }

  const emplacement = (id: string, localId: string, nom: string): Emplacement => {
    const exemplaires = parId.get(id) ?? [];
    const officielle = estOfficielle(localId, officielles) && officielles > 0;
    return {
      id,
      nom,
      numero: officielle ? `${localId}/${officielles}` : localId,
      possedee: exemplaires.length > 0,
      quantite: somme(exemplaires, (c) => c.quantity),
      image: exemplaires.length > 0 ? urlVignette(exemplaires[0].imageUrl) : null,
    };
  };

  const liste = [
    ...set.cards.map((c) => ({ id: c.id, localId: c.localId, nom: c.name })),
    ...[...parId.entries()]
      .filter(([id]) => !set.cards.some((c) => c.id === id))
      .map(([id, [carte]]) => ({ id, localId: carte.localId, nom: carte.name })),
  ];
  const cases = liste.map((c) => ({
    officielle: estOfficielle(c.localId, officielles),
    vue: emplacement(c.id, c.localId, c.nom),
  }));

  const speciales = cases.filter((c) => !c.officielle).map((c) => c.vue);

  return {
    progression: progression(
      officiellesPossedees(siennes, officielles).size,
      totalACompleter(set),
    ),
    progressionSpeciales: progression(
      speciales.filter((e) => e.possedee).length,
      speciales.length,
    ),
    valeurEur: resumer(siennes).totalEur,
    officielles: cases.filter((c) => c.officielle).map((c) => c.vue),
    speciales,
  };
}

/** Choix d'affichage de la grille d'une extension. */
export type FiltreCartes = 'toutes' | 'manquantes' | 'possedees';

export function filtrerEmplacements(
  emplacements: readonly Emplacement[],
  filtre: FiltreCartes,
): Emplacement[] {
  switch (filtre) {
    case 'toutes':
      return [...emplacements];
    case 'manquantes':
      return emplacements.filter((e) => !e.possedee);
    case 'possedees':
      return emplacements.filter((e) => e.possedee);
  }
}
