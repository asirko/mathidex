/**
 * Recherche des cartes candidates dans l'index local (ADR 0018), à partir de ce que l'OCR a
 * lu. Chaque piste renvoie des cartes possibles ; le classement est fait ensuite
 * (`candidate-ranking.ts`). Fonctions pures.
 */

import { CardNumber } from '../parsing/card-text-parser';
import { CardIndex, IndexedCard, IndexedSet, normalizeLocalId } from './card-index';
import { NameReading, nameSimilarity } from './fuzzy-text';

/**
 * Extensions désignées par un code, avec leur galerie éventuelle : les cartes « TG05/TG30 »
 * de Stars Étincelantes portent le code « BRS » mais sont rangées dans `swsh9tg`.
 */
export function withGallerySets(index: CardIndex, setIds: Iterable<string>): string[] {
  const result: string[] = [];
  for (const id of setIds) {
    for (const candidate of [id, `${id}tg`, `${id}gg`]) {
      if (index.sets.has(candidate) && !result.includes(candidate)) result.push(candidate);
    }
  }
  return result;
}

/** Le numéro lu est-il celui de la carte ? « 025 » = « 25 », « TG05 » = « TG5 ». */
export function sameNumber(card: IndexedCard, number: CardNumber): boolean {
  return card.number === normalizeLocalId(number.localId);
}

/**
 * Le numéro lu est-il celui de la carte ? `near` : même préfixe, au moins 2 chiffres de part
 * et d'autre, et un seul chiffre différent (« 063 » lu pour « 083 »). Un numéro d'un seul
 * chiffre n'a pas de voisin : n'importe quel chiffre le serait.
 */
export function numberMatch(card: IndexedCard, number: CardNumber): 'exact' | 'near' | null {
  if (sameNumber(card, number)) return 'exact';
  const parts = (id: string) => /^([A-Za-z]*)([0-9]+)$/.exec(id.trim());
  const read = parts(number.localId);
  const own = parts(card.localId);
  if (!read || !own || read[1].toUpperCase() !== own[1].toUpperCase()) return null;
  const [a, b] = [read[2], own[2]];
  if (a.length !== b.length || a.length < 2) return null;
  return [...a].filter((digit, i) => digit !== b[i]).length === 1 ? 'near' : null;
}

/**
 * E5-04 — Cartes récentes : code d'extension + numéro (« SVI » + « 025/198 »). `codeSetIds`
 * sont les extensions que TCGdex associe au code lu (`findSetsByCode`). Le total n'est pas
 * exigé ici : il départage ensuite au classement.
 */
export function findByCodeAndNumber(
  index: CardIndex,
  codeSetIds: Iterable<string>,
  number: CardNumber,
): IndexedCard[] {
  return withGallerySets(index, codeSetIds).flatMap((setId) =>
    (index.bySet.get(setId) ?? []).filter((card) => sameNumber(card, number)),
  );
}

/**
 * Le total lu (« /102 ») est-il celui de l'extension ? `near` : même nombre de chiffres et
 * un seul chiffre différent (« 196 » lu pour « 198 », « 162 » pour « 102 »).
 */
export function totalMatch(set: IndexedSet, number: CardNumber): 'exact' | 'near' | null {
  if (set.official <= 0) return null;
  if (set.official === number.totalNumber) return 'exact';
  const expected = String(set.official);
  const read = String(number.totalNumber);
  if (expected.length !== read.length) return null;
  const differences = [...expected].filter((digit, i) => digit !== read[i]).length;
  return differences === 1 ? 'near' : null;
}

/**
 * E5-05 — Numéro et total (« 4/102 ») : cartes de ce numéro dans les extensions dont le
 * total imprimé correspond, exactement ou à un chiffre près. Sans code, plusieurs
 * extensions partagent souvent un total (102 : Set de Base et Triomphant) : le nom
 * départagera au classement.
 */
export function findByNumberAndTotal(index: CardIndex, number: CardNumber): IndexedCard[] {
  const result: IndexedCard[] = [];
  for (const set of index.sets.values()) {
    if (!totalMatch(set, number)) continue;
    for (const card of index.bySet.get(set.id) ?? []) {
      if (sameNumber(card, number)) result.push(card);
    }
  }
  return result;
}

/** Ressemblance minimale pour qu'un nom désigne des candidates (voir `nameSimilarity`). */
export const MIN_NAME_SIMILARITY = 0.5;

/**
 * E5-05 — Nom : toutes les cartes dont le nom ressemble à la lecture (accents et casse
 * ignorés, quelques erreurs tolérées, nom tronqué ou noyé dans le texte de la zone).
 * Un nom courant (« Pikachu ») désigne des dizaines de cartes : le numéro, le total et le
 * code départageront au classement.
 */
export function findByName(
  index: CardIndex,
  reading: NameReading,
  minSimilarity = MIN_NAME_SIMILARITY,
): IndexedCard[] {
  if (!reading.name && !reading.text) return [];
  const result: IndexedCard[] = [];
  for (const [key, cards] of index.byKey) {
    if (nameSimilarity(key, reading, cards[0].head) >= minSimilarity) result.push(...cards);
  }
  return result;
}
