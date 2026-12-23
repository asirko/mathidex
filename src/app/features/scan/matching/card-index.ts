/**
 * Index local des cartes TCGdex pour la recherche de candidats (ADR 0018).
 * Construit à partir de `getCardIndex()` et `getSets()`. Fonctions pures.
 */

import { TcgdexCardSummary, TcgdexSetSummary } from '../../../data/tcgdex/tcgdex.models';
import { normalizeName } from './fuzzy-text';

export interface IndexedSet {
  id: string;
  name: string;
  /** Total imprimé après la barre (« 025/198 » → 198). */
  official: number;
  /** Position dans la liste TCGdex, à peu près chronologique : plus grand = plus récent. */
  order: number;
}

export interface IndexedCard {
  id: string;
  setId: string;
  /** Numéro TCGdex tel quel (« 025 », « 4 », « TG05 »). */
  localId: string;
  name: string;
  image?: string;
  /** Nom normalisé : minuscules, sans accents, ni espaces ni ponctuation. */
  key: string;
  /** Premier mot du nom, normalisé (« Psykokwak d'Ondine » → « psykokwak »). */
  head: string;
  /** Numéro normalisé, comparable à une lecture OCR (voir `normalizeLocalId`). */
  number: string;
}

export interface CardIndex {
  cards: IndexedCard[];
  sets: ReadonlyMap<string, IndexedSet>;
  bySet: ReadonlyMap<string, IndexedCard[]>;
  /** Cartes par nom normalisé : un nom (« pikachu ») peut viser des dizaines de cartes. */
  byKey: ReadonlyMap<string, IndexedCard[]>;
  /** Extensions de l'époque Wizards of the Coast (1999-2003). */
  wizardsSets: ReadonlySet<string>;
}

export interface CardIndexOptions {
  /** Extensions à ignorer (TCG Pocket, jeu mobile sans cartes physiques). */
  excluded?: Iterable<string>;
  /** Extensions de l'époque Wizards (séries `base`, `neo`, `ecard`). */
  wizardsEra?: Iterable<string>;
}

/**
 * Numéro comparable d'une carte : préfixe en majuscules, zéros de tête retirés.
 * « 025 » → « 25 », « TG05 » → « TG5 », « sv001 » → « SV1 ».
 */
export function normalizeLocalId(localId: string): string {
  const match = /^([A-Za-z]*)0*(\d+)([A-Za-z]*)$/.exec(localId.trim());
  if (!match) return localId.trim().toUpperCase();
  const [, prefix, digits, suffix] = match;
  return `${prefix.toUpperCase()}${digits}${suffix.toUpperCase()}`;
}

/** Id de l'extension d'une carte : son id est `<extension>-<localId>`. */
export function setIdOf(card: Pick<TcgdexCardSummary, 'id' | 'localId'>): string {
  const suffix = `-${card.localId}`;
  if (card.id.endsWith(suffix)) return card.id.slice(0, -suffix.length);
  const dash = card.id.lastIndexOf('-');
  return dash > 0 ? card.id.slice(0, dash) : card.id;
}

/** Index des cartes. Les cartes d'une extension inconnue ou exclue sont ignorées. */
export function buildCardIndex(
  cards: readonly TcgdexCardSummary[],
  sets: readonly TcgdexSetSummary[],
  options: CardIndexOptions = {},
): CardIndex {
  const excluded = new Set(options.excluded ?? []);
  const setMap = new Map<string, IndexedSet>();
  sets.forEach((set, order) => {
    if (excluded.has(set.id)) return;
    setMap.set(set.id, { id: set.id, name: set.name, official: set.cardCount.official, order });
  });

  const indexed: IndexedCard[] = [];
  const bySet = new Map<string, IndexedCard[]>();
  const byKey = new Map<string, IndexedCard[]>();
  for (const card of cards) {
    const setId = setIdOf(card);
    if (!setMap.has(setId)) continue;
    const entry: IndexedCard = {
      id: card.id,
      setId,
      localId: card.localId,
      name: card.name,
      ...(card.image ? { image: card.image } : {}),
      key: normalizeName(card.name),
      head: normalizeName(card.name.split(/[\s']/)[0]),
      number: normalizeLocalId(card.localId),
    };
    indexed.push(entry);
    push(bySet, setId, entry);
    if (entry.key) push(byKey, entry.key, entry);
  }
  const wizardsSets = new Set([...(options.wizardsEra ?? [])].filter((id) => setMap.has(id)));
  return { cards: indexed, sets: setMap, bySet, byKey, wizardsSets };
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
