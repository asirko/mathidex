/**
 * Calculs de l'écran Pokédex (E12, ADR 0051) : une case par Pokémon, et toutes les
 * cartes d'un Pokémon, possédées ou non (ADR 0055). Fonctions pures.
 */

import { CollectionCard, LIBELLES_VARIANT } from '../../data/cartes/collection-card.models';
import { CarteExistante, POKEDEX } from '../../data/pokedex/pokedex';
import { TcgdexSetSummary } from '../../data/tcgdex/tcgdex.models';
import {
  compter,
  estApproximatif,
  formaterPrix,
  regrouperParCarte,
  urlVignette,
  valeurTotale,
} from '../collection/collection-vue';
import { FiltreCartes, Progression, progression } from '../series/series-vue';

export type FiltrePokedex = 'tous' | 'possedes' | 'manquants';

export const FILTRES_POKEDEX: readonly FiltrePokedex[] = ['tous', 'possedes', 'manquants'];

/** Une case de la grille. */
export interface CasePokemon {
  numero: number;
  nom: string;
  /** Au moins une carte de ce Pokémon dans la collection ; sinon « ? ». */
  possede: boolean;
  /** Carte ajoutée le plus récemment parmi celles qui ont une image. */
  image: string | null;
  exemplaires: number;
  /** « 151, Set de Base » ; vide si le Pokémon n'est pas possédé. */
  series: string;
}

/** Nom et rang de chaque série TCGdex, par id. */
export type OrdreSeries = ReadonlyMap<string, { nom: string; rang: number }>;

/** « n° 0025 » : numéro sur 4 chiffres, comme dans les jeux. */
export function libelleNumero(numero: number): string {
  return `n° ${String(numero).padStart(4, '0')}`;
}

/**
 * Séries des lignes, dans l'ordre de TCGdex (à peu près chronologique) ; celles que TCGdex
 * ne connaît pas à la fin, sous leur id.
 */
function seriesDesLignes(
  lignes: readonly CollectionCard[],
  ordre: OrdreSeries,
): { id: string; nom: string }[] {
  return [...new Set(lignes.map((l) => l.setId))]
    .map((id) => ({ id, nom: ordre.get(id)?.nom ?? id, rang: ordre.get(id)?.rang ?? Infinity }))
    .sort((a, b) => (a.rang === b.rang ? a.id.localeCompare(b.id) : a.rang - b.rang))
    .map(({ id, nom }) => ({ id, nom }));
}

export function ordreDesSeries(sets: readonly TcgdexSetSummary[]): OrdreSeries {
  return new Map(sets.map((s, rang) => [s.id, { nom: s.name, rang }]));
}

/**
 * Toutes les cases, dans l'ordre du Pokédex national. `ordre` nul tant que les noms des
 * séries ne sont pas chargés : on donne alors leur nombre.
 */
export function casesPokedex(
  parNumero: ReadonlyMap<number, readonly CollectionCard[]>,
  ordre: OrdreSeries | null,
): CasePokemon[] {
  return POKEDEX.map(({ numero, nom }) => {
    const lignes = parNumero.get(numero) ?? [];
    const avecImage = lignes.find((l) => l.imageUrl.trim() !== '');
    let series = '';
    if (lignes.length > 0) {
      series = ordre
        ? seriesDesLignes(lignes, ordre)
            .map((s) => s.nom)
            .join(', ')
        : compter(new Set(lignes.map((l) => l.setId)).size, 'série');
    }
    return {
      numero,
      nom,
      possede: lignes.length > 0,
      image: avecImage ? urlVignette(avecImage.imageUrl) : null,
      exemplaires: lignes.reduce((n, l) => n + l.quantity, 0),
      series,
    };
  });
}

export function filtrerCases(cases: readonly CasePokemon[], filtre: FiltrePokedex): CasePokemon[] {
  if (filtre === 'tous') return [...cases];
  return cases.filter((c) => c.possede === (filtre === 'possedes'));
}

/** Une carte d'un Pokémon, possédée ou manquante. */
export interface CarteDuPokemon {
  /** `tcgdexId`, pour ouvrir la fiche d'une carte possédée. */
  id: string;
  nom: string;
  numero: string;
  setId: string;
  /** Nom de la série. */
  serie: string;
  image: string | null;
  /** 0 : carte manquante. */
  quantite: number;
  /** « Normale, Reverse » : versions possédées ; vide si la carte manque. */
  versions: string;
}

const parNumeroDeCarte = new Intl.Collator('fr', { numeric: true });

/**
 * Cartes d'un Pokémon : celles qui existent, plus celles de la collection que TCGdex ne liste
 * pas ; par série, de la plus ancienne à la plus récente, puis par numéro.
 */
export function cartesDuPokemon(
  lignes: readonly CollectionCard[],
  existantes: readonly CarteExistante[],
  ordre: OrdreSeries,
): CarteDuPokemon[] {
  const possedees = new Map(regrouperParCarte(lignes).map((g) => [g.id, g]));
  const manquantes = existantes.filter((c) => !possedees.has(c.id));
  const rang = (setId: string) => ordre.get(setId)?.rang ?? Number.MAX_SAFE_INTEGER;
  const images = new Map(existantes.map((c) => [c.id, c.image ?? '']));
  return [
    ...[...possedees.values()].map((g) => ({
      setId: g.setId,
      id: g.id,
      nom: g.name,
      numero: g.localId,
      image: urlVignette(g.imageUrl) ?? urlVignette(images.get(g.id) ?? ''),
      quantite: g.quantite,
      versions: [...new Set(g.versions.map((v) => LIBELLES_VARIANT[v.variant]))].join(', '),
    })),
    ...manquantes.map((c) => ({
      setId: c.setId,
      id: c.id,
      nom: c.name,
      numero: c.localId,
      image: urlVignette(c.image ?? ''),
      quantite: 0,
      versions: '',
    })),
  ]
    .sort(
      (a, b) =>
        rang(a.setId) - rang(b.setId) ||
        a.setId.localeCompare(b.setId) ||
        parNumeroDeCarte.compare(a.numero, b.numero),
    )
    .map((carte) => ({ ...carte, serie: ordre.get(carte.setId)?.nom ?? carte.setId }));
}

export function filtrerCartes(
  cartes: readonly CarteDuPokemon[],
  filtre: FiltreCartes,
): CarteDuPokemon[] {
  if (filtre === 'toutes') return [...cartes];
  return cartes.filter((c) => c.quantite > 0 === (filtre === 'possedees'));
}

/** Chiffres clés en tête de la page d'un Pokémon. */
export interface ChiffresPokemon {
  /** Cartes différentes possédées, sur toutes celles qui existent. */
  cartes: Progression;
  exemplaires: number;
  /** Séries où l'on a ce Pokémon, sur celles où il existe. */
  series: Progression;
  /** Valeur des exemplaires possédés ; `null` si aucun n'a de prix. */
  valeur: string | null;
  /** Prix unitaire de la carte la plus chère ; `null` sans prix. */
  plusChere: string | null;
}

export function chiffresPokemon(
  lignes: readonly CollectionCard[],
  cartes: readonly CarteDuPokemon[],
): ChiffresPokemon {
  const possedees = filtrerCartes(cartes, 'possedees');
  const series = (liste: readonly CarteDuPokemon[]) => new Set(liste.map((c) => c.setId)).size;
  let chere: { prix: number; approximatif: boolean } | null = null;
  for (const { prixMax, prixMaxApproximatif } of regrouperParCarte(lignes)) {
    if (prixMax !== null && (!chere || prixMax > chere.prix)) {
      chere = { prix: prixMax, approximatif: prixMaxApproximatif };
    }
  }
  return {
    cartes: progression(possedees.length, cartes.length),
    exemplaires: possedees.reduce((n, c) => n + c.quantite, 0),
    series: progression(series(possedees), series(cartes)),
    valeur: chere && formaterPrix(valeurTotale(lignes), lignes.some(estApproximatif)),
    plusChere: chere && formaterPrix(chere.prix, chere.approximatif),
  };
}
