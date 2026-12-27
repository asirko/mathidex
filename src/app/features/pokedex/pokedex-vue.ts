/**
 * Calculs de l'écran Pokédex (E12, ADR 0051) : une case par Pokémon, et les cartes d'un
 * Pokémon rangées par série. Fonctions pures.
 */

import { CollectionCard, LIBELLES_VARIANT } from '../../data/cartes/collection-card.models';
import { POKEDEX } from '../../data/pokedex/pokedex';
import { TcgdexSetSummary } from '../../data/tcgdex/tcgdex.models';
import { compter, regrouperParCarte, urlVignette } from '../collection/collection-vue';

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

/** Une carte possédée d'un Pokémon. */
export interface CarteDuPokemon {
  /** `tcgdexId`, pour ouvrir sa fiche. */
  id: string;
  nom: string;
  numero: string;
  image: string | null;
  quantite: number;
  /** « Normale, Reverse » : versions possédées. */
  versions: string;
}

export interface SerieDuPokemon {
  id: string;
  nom: string;
  cartes: CarteDuPokemon[];
}

const parNumeroDeCarte = new Intl.Collator('fr', { numeric: true });

/** Les cartes possédées d'un Pokémon, par série puis par numéro. */
export function seriesDuPokemon(
  lignes: readonly CollectionCard[],
  ordre: OrdreSeries,
): SerieDuPokemon[] {
  const groupes = regrouperParCarte(lignes);
  return seriesDesLignes(lignes, ordre).map(({ id, nom }) => ({
    id,
    nom,
    cartes: groupes
      .filter((g) => g.setId === id)
      .sort((a, b) => parNumeroDeCarte.compare(a.localId, b.localId))
      .map((g) => ({
        id: g.id,
        nom: g.name,
        numero: g.localId,
        image: urlVignette(g.imageUrl),
        quantite: g.quantite,
        versions: [...new Set(g.versions.map((v) => LIBELLES_VARIANT[v.variant]))].join(', '),
      })),
  }));
}
