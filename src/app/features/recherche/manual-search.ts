/**
 * Recherche manuelle d'une carte dans l'index local (E7-03, ADR 0018 et 0021) : par nom avec
 * autocomplétion, par extension et numéro, ou les deux. Le nom tolère les accents, la casse
 * et les fautes de frappe (« Salameche », « dracofeu »). Fonctions pures : aucun appel réseau,
 * tout se fait sur l'index en cache.
 */

import { CardIndex, IndexedCard, IndexedSet, normalizeLocalId } from '../scan/matching/card-index';
import { withGallerySets } from '../scan/matching/candidate-search';
import { editDistance, nameTolerance, normalizeName } from '../scan/matching/fuzzy-text';

/** Ressemblance d'un nom à la saisie, de la plus sûre à la moins sûre (voir `nameQueryScore`). */
const EXACT = 1;
/** Début du nom (« drac » → « Dracaufeu ») : l'autocomplétion. */
const PREFIX = 0.9;
/** Début d'un autre mot du nom (« ondine » → « Psykokwak d'Ondine »). */
const WORD_PREFIX = 0.8;
/** Nom entier à quelques fautes près (« dracofeu » → « Dracaufeu »). */
const TYPO = 0.7;
/** Début du nom à quelques fautes près (« pikatch » → « Pikachu-ex »). */
const TYPO_PREFIX = 0.6;
/** Morceau quelconque du nom (« raptor » → « Étouraptor »). */
const INSIDE = 0.5;
/**
 * Bonus (au plus) selon la part du nom déjà tapée ou l'absence de faute : départage deux
 * noms du même rang sans jamais faire passer l'un au rang au-dessus.
 */
const BONUS = 0.05;
/** Lettres minimales pour chercher ailleurs qu'au début du nom : « ra » est partout. */
const MIN_INSIDE = 3;

/** Nombre de noms proposés par l'autocomplétion. */
export const MAX_SUGGESTIONS = 8;
/** Nombre de cartes affichées au plus : au-delà, on invite à préciser. */
export const MAX_RESULTS = 60;

/**
 * Ressemblance (0 à 1) entre un nom de carte et la saisie, tous deux normalisés
 * (`normalizeName`). `words` : les mots du nom, normalisés (« psykokwak », « d », « ondine »).
 * 0 : sans rapport. Les fautes tolérées suivent `nameTolerance`, comme pour l'OCR : aucune
 * jusqu'à 4 lettres, une jusqu'à 7, deux au-delà.
 */
export function nameQueryScore(key: string, query: string, words: readonly string[] = []): number {
  if (!key || !query) return 0;
  if (key === query) return EXACT;
  if (key.startsWith(query)) return PREFIX + share(query.length, key.length);

  if (query.length >= MIN_INSIDE && words.slice(1).some((word) => word.startsWith(query))) {
    return WORD_PREFIX + share(query.length, key.length);
  }

  const tolerance = nameTolerance(key.length);
  if (Math.abs(key.length - query.length) <= tolerance) {
    const distance = editDistance(query, key);
    if (distance <= tolerance) return TYPO + BONUS * (1 - distance / key.length);
  }

  // Début du nom avec des fautes : la saisie peut compter une lettre de plus ou de moins que
  // le début qu'elle vise (« dracofeu » pour « dracaufeu », début de « dracaufeuex »).
  const prefixTolerance = nameTolerance(query.length);
  if (prefixTolerance > 0 && query.length < key.length) {
    let best = Infinity;
    for (let length = query.length - 1; length <= query.length + 1; length++) {
      if (length > 0 && length <= key.length) {
        best = Math.min(best, editDistance(query, key.slice(0, length)));
      }
    }
    if (best <= prefixTolerance) return TYPO_PREFIX + share(query.length - best, key.length);
  }

  if (query.length >= MIN_INSIDE && key.includes(query)) {
    return INSIDE + share(query.length, key.length);
  }
  return 0;
}

/** Bonus proportionnel à la part `part / whole`, toujours < `BONUS`. */
function share(part: number, whole: number): number {
  return (BONUS * Math.max(0, Math.min(part, whole))) / (whole + 1);
}

/** Mots d'un nom de carte, normalisés : « Psykokwak d'Ondine » → psykokwak, d, ondine. */
export function nameWords(name: string): string[] {
  return name
    .split(/[\s'’-]+/)
    .map(normalizeName)
    .filter(Boolean);
}

/** Numéro saisi : « 25 », « 025/198 », « TG05/TG30 ». */
export interface NumberQuery {
  /** Numéro normalisé, comparable à `IndexedCard.number` (« 025 » → « 25 »). */
  number: string;
  /** Total imprimé après la barre, s'il est saisi. */
  total: number | null;
}

/** Numéro saisi à la main ; `null` s'il n'est pas compris. Espaces et casse ignorés. */
export function parseNumberQuery(text: string): NumberQuery | null {
  const match = /^([a-z]*\d+[a-z]*)(?:\/[a-z]*(\d+))?$/i.exec(text.replace(/\s+/g, ''));
  if (!match) return null;
  return { number: normalizeLocalId(match[1]), total: match[2] ? Number(match[2]) : null };
}

/** Ce que l'enfant a saisi. Les champs vides sont ignorés. */
export interface ManualQuery {
  name: string;
  number: string;
  /** Extension choisie dans la liste ; ses galeries (« TG », « GG ») sont incluses. */
  setId: string | null;
}

/** Un nom proposé par l'autocomplétion, et toutes les cartes qui le portent. */
export interface NameSuggestion {
  key: string;
  name: string;
  score: number;
  cards: IndexedCard[];
}

export interface ManualSearchResult {
  /** Noms proposés, le plus ressemblant d'abord (au plus `MAX_SUGGESTIONS`). */
  suggestions: NameSuggestion[];
  /** Cartes trouvées, au plus `limit` : nom le plus ressemblant, puis la plus récente. */
  cards: IndexedCard[];
  /** Nombre total de cartes trouvées, avant la limite. */
  total: number;
  /** Faux si un numéro est saisi mais pas compris : il est alors ignoré. */
  numberUnderstood: boolean;
}

const EMPTY: ManualSearchResult = { suggestions: [], cards: [], total: 0, numberUnderstood: true };

/**
 * Recherche manuelle. Sans nom, il faut une extension ou un numéro. L'extension et le numéro
 * restreignent les cartes, puis le nom les classe et propose les noms à compléter parmi
 * celles qui restent : choisir une extension d'abord limite l'autocomplétion à ses cartes.
 */
export function manualSearch(
  index: CardIndex,
  query: ManualQuery,
  limit = MAX_RESULTS,
): ManualSearchResult {
  const name = normalizeName(query.name);
  const numberText = query.number.trim();
  const number = numberText ? parseNumberQuery(numberText) : null;
  const numberUnderstood = !numberText || number !== null;
  const setIds = query.setId ? withGallerySets(index, [query.setId]) : null;
  const filtered = setIds !== null || number !== null;
  if (!name && !filtered) return { ...EMPTY, numberUnderstood };

  let pool = setIds ? setIds.flatMap((id) => index.bySet.get(id) ?? []) : index.cards;
  if (number) pool = pool.filter((card) => numberMatches(index, card, number));

  // Une extension choisie se parcourt dans l'ordre de ses numéros, images ou pas.
  const imagesFirst = setIds === null;
  let cards: IndexedCard[];
  let suggestions: NameSuggestion[] = [];
  if (name) {
    suggestions = suggestNames(filtered ? groupByKey(pool) : index.byKey, name);
    cards = suggestions.flatMap((s) => sortByRecent(index, s.cards, imagesFirst));
  } else {
    cards = sortByRecent(index, pool, imagesFirst);
  }
  return {
    suggestions: suggestions.slice(0, MAX_SUGGESTIONS),
    cards: cards.slice(0, limit),
    total: cards.length,
    numberUnderstood,
  };
}

/** Noms ressemblant à la saisie, le plus ressemblant d'abord, puis le plus court. */
export function suggestNames(
  byKey: ReadonlyMap<string, readonly IndexedCard[]>,
  text: string,
): NameSuggestion[] {
  const query = normalizeName(text);
  const suggestions: NameSuggestion[] = [];
  for (const [key, cards] of byKey) {
    const score = nameQueryScore(key, query, nameWords(cards[0].name));
    if (score > 0) suggestions.push({ key, name: displayName(cards), score, cards: [...cards] });
  }
  return suggestions.sort(
    (a, b) => b.score - a.score || a.key.length - b.key.length || a.name.localeCompare(b.name, 'fr'),
  );
}

/** Le numéro (et le total, s'il est saisi) est-il celui de la carte ? */
function numberMatches(index: CardIndex, card: IndexedCard, query: NumberQuery): boolean {
  if (card.number !== query.number) return false;
  return query.total === null || index.sets.get(card.setId)?.official === query.total;
}

function groupByKey(cards: readonly IndexedCard[]): Map<string, IndexedCard[]> {
  const byKey = new Map<string, IndexedCard[]>();
  for (const card of cards) {
    if (!card.key) continue;
    const list = byKey.get(card.key);
    if (list) list.push(card);
    else byKey.set(card.key, [card]);
  }
  return byKey;
}

/**
 * Nom affiché pour un nom normalisé : l'écriture la plus fréquente (« Dracaufeu-ex » et
 * « Dracaufeu ex » ont le même nom normalisé).
 */
function displayName(cards: readonly IndexedCard[]): string {
  const counts = new Map<string, number>();
  for (const card of cards) counts.set(card.name, (counts.get(card.name) ?? 0) + 1);
  return [...counts].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
}

/**
 * Extension la plus récente d'abord, puis par numéro dans l'extension. `imagesFirst` : les
 * cartes que TCGdex montre en image passent devant (l'enfant reconnaît la sienne à l'image ;
 * celles sans image sont surtout des promos et des cartes anciennes).
 */
export function sortByRecent(
  index: CardIndex,
  cards: readonly IndexedCard[],
  imagesFirst = false,
): IndexedCard[] {
  const order = (card: IndexedCard) => index.sets.get(card.setId)?.order ?? -1;
  const image = (card: IndexedCard) => (imagesFirst && card.image ? 1 : 0);
  return [...cards].sort(
    (a, b) =>
      image(b) - image(a) ||
      order(b) - order(a) ||
      a.localId.localeCompare(b.localId, 'fr', { numeric: true }) ||
      a.id.localeCompare(b.id),
  );
}

/** Extensions proposées dans la liste de choix, la plus récente d'abord. */
export function setOptions(index: CardIndex): IndexedSet[] {
  return [...index.sets.values()].sort((a, b) => b.order - a.order);
}
