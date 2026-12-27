/**
 * Pokédex national (ADR 0051) : liste des Pokémon et Pokémon représentés par une carte,
 * retrouvés d'après son nom français. Fonctions pures.
 */

import { CollectionCard } from '../cartes/collection-card.models';
import { TcgdexCardSummary } from '../tcgdex/tcgdex.models';
import { NOMS_POKEMON } from './noms-pokemon';

export interface Pokemon {
  /** Numéro du Pokédex national, à partir de 1. */
  numero: number;
  nom: string;
}

export const POKEDEX: readonly Pokemon[] = NOMS_POKEMON.map((nom, i) => ({ numero: i + 1, nom }));

/**
 * Noms écrits autrement sur certaines cartes TCGdex (fautes de frappe, anciennes graphies,
 * formes collées), avec le nom officiel. Relevés en comparant toutes les cartes françaises
 * à leur numéro de Pokédex TCGdex.
 */
const AUTRES_GRAPHIES: Readonly<Record<string, string>> = {
  Carchacrock: 'Carchacrok',
  Crocodil: 'Crocrodil',
  Deuxmiaou: 'Mewtwo',
  Élector: 'Électhor',
  Fleurisson: 'Feurisson',
  Flygon: 'Libégon',
  Forretress: 'Foretress',
  Gradhyena: 'Grahyèna',
  Maraistre: 'Maraiste',
  Marcracrin: 'Marcacrin',
  'Mime Junior': 'Mime Jr.',
  Nœufnœuf: 'Noeunoeuf',
  Nostenfert: 'Nostenfer',
  Polychombr: 'Polichombr',
  Pomdepic: 'Pomdepik',
  PrimoGroudon: 'Groudon',
  PrimoKyogre: 'Kyogre',
  Raflésia: 'Rafflesia',
  Sachanobi: 'Amphinobi',
  Statoss: 'Staross',
  Taupikeur: 'Taupiqueur',
};

/** Mots d'un nom, comparables : sans accents ni ponctuation, « ♀ » et « ♂ » en toutes lettres. */
function mots(nom: string): string[] {
  return nom
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/♀/g, ' femelle ')
    .replace(/♂/g, ' male ')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

const cle = (nom: string) => mots(nom).join(' ');

const NUMERO_PAR_NOM: ReadonlyMap<string, number> = (() => {
  const numeros = new Map(POKEDEX.map(({ numero, nom }) => [cle(nom), numero]));
  for (const [graphie, officiel] of Object.entries(AUTRES_GRAPHIES)) {
    const numero = numeros.get(cle(officiel));
    if (numero !== undefined) numeros.set(cle(graphie), numero);
  }
  return numeros;
})();

/** Nombre de mots du nom de Pokémon le plus long. */
const MOTS_MAX = Math.max(...[...NUMERO_PAR_NOM.keys()].map((nom) => nom.split(' ').length));

/**
 * Numéros des Pokémon nommés sur une carte, dans l'ordre du nom : « Dracaufeu-ex » → [6],
 * « Pikachu et Zekrom-GX » → [25, 644]. On compare des mots entiers (« Mewtwo » n'est pas
 * « Mew »), le nom le plus long d'abord (« Porygon-Z » n'est pas « Porygon »).
 */
export function numerosDuNom(nomDeCarte: string): number[] {
  const liste = mots(nomDeCarte);
  const numeros = new Set<number>();
  let i = 0;
  while (i < liste.length) {
    let longueur = Math.min(MOTS_MAX, liste.length - i);
    for (; longueur > 0; longueur--) {
      const numero = NUMERO_PAR_NOM.get(liste.slice(i, i + longueur).join(' '));
      if (numero !== undefined) {
        numeros.add(numero);
        break;
      }
    }
    i += Math.max(1, longueur);
  }
  return [...numeros];
}

/** Range des cartes par numéro de Pokémon, dans l'ordre reçu ; une carte à deux Pokémon, deux fois. */
function rangerParNumero<T extends { name: string }>(cartes: Iterable<T>): Map<number, T[]> {
  const parNumero = new Map<number, T[]>();
  // Les mêmes noms reviennent beaucoup : chacun n'est analysé qu'une fois.
  const connus = new Map<string, number[]>();
  for (const carte of cartes) {
    let numeros = connus.get(carte.name);
    if (!numeros) connus.set(carte.name, (numeros = numerosDuNom(carte.name)));
    for (const numero of numeros) {
      const liste = parNumero.get(numero);
      if (liste) liste.push(carte);
      else parNumero.set(numero, [carte]);
    }
  }
  return parNumero;
}

/**
 * Lignes de la collection par numéro de Pokémon, dans l'ordre reçu. Une carte à plusieurs
 * Pokémon compte pour chacun. Un Dresseur ou une Énergie qui cite un Pokémon (« Lien
 * Spirituel Dracaufeu ») ne compte pas ; sans `details` (ADR 0034), on se fie au nom.
 */
export function parPokemon(cartes: readonly CollectionCard[]): Map<number, CollectionCard[]> {
  return rangerParNumero(
    cartes.filter(({ details }) => !details?.category || details.category === 'Pokémon'),
  );
}

/** Une carte qui existe, avec l'id de sa série. */
export interface CarteExistante extends TcgdexCardSummary {
  setId: string;
}

/**
 * Toutes les cartes françaises par numéro de Pokémon (ADR 0055), sans les cartes Dresseur
 * (`dresseurs`, par id) ni celles des séries `exclues` (TCG Pocket, sans cartes physiques).
 */
export function existantesParPokemon(
  cartes: readonly CarteExistante[],
  dresseurs: Iterable<string>,
  exclues: Iterable<string>,
): Map<number, CarteExistante[]> {
  const ids = new Set(dresseurs);
  const series = new Set(exclues);
  return rangerParNumero(cartes.filter((c) => !ids.has(c.id) && !series.has(c.setId)));
}
