/**
 * E5-06 — Fusion des pistes de recherche, score et limitation à 3 candidats. Fonctions pures.
 */

import { CardNumber, WIZARDS_LAST_YEAR } from '../parsing/card-text-parser';
import { CardIndex, IndexedCard, IndexedSet } from './card-index';
import {
  findByCodeAndNumber,
  findByName,
  findByNumberAndTotal,
  numberMatch,
  totalMatch,
  withGallerySets,
} from './candidate-search';
import { NameReading, nameSimilarity, toNameReading } from './fuzzy-text';

/** Ce que l'OCR a lu sur la carte ; chaque champ peut manquer. */
export interface CandidateQuery {
  number: CardNumber | null;
  setCode: string | null;
  /** Nom isolé par le parser. */
  name: string | null;
  /** Texte brut de la zone du nom, où un nom connu peut se cacher dans le bruit. */
  nameText?: string;
  /** Année de copyright lue en bas de la carte (`parseCopyrightYear`). */
  copyrightYear?: number | null;
}

/** Ce qui, dans la lecture, désigne la carte. */
export interface Evidence {
  /** Le code lu est celui de l'extension de la carte. */
  code: boolean;
  /** Le numéro lu est celui de la carte, exactement ou à un chiffre près (`numberMatch`). */
  number: 'exact' | 'near' | null;
  /** Le total lu est celui de l'extension, exactement ou à un chiffre près. */
  total: 'exact' | 'near' | null;
  /** Ressemblance du nom, de 0 à 1 (`nameSimilarity`). */
  name: number;
}

export interface CardCandidate {
  card: IndexedCard;
  set: IndexedSet;
  /** De 0 à 1 : 1 quand code, numéro, total et nom concordent tous. */
  score: number;
  evidence: Evidence;
}

/**
 * Poids de chaque indice (total 1), réglés sur le banc (41 cartes simulées, 55 photos) :
 * - numéro + total exacts (0,4) désignent presque toujours une carte unique et passent
 *   devant un nom seul (0,35) : sur les photos, un nom mal lu (« Paykokwak ») ressemble à
 *   des dizaines de cartes alors que « 045/182 » est juste. Le faux numéro du copyright des
 *   vieilles cartes (« ©1995, 96, 98 ») est écarté par le parser ;
 * - le nom départage deux cartes de même numéro ou total ;
 * - un numéro ou un total à un chiffre près compte pour moitié (« 063 » lu pour « 083 ») ;
 * - le code et le numéro désignent à eux deux une carte unique.
 * Un indice absent (pas de code sur les vieilles cartes, numéro illisible) n'apporte rien :
 * le score baisse, la carte reste proposée si un autre indice la désigne.
 */
export const SCORE_WEIGHTS = {
  code: 0.25,
  numberExact: 0.2,
  numberNear: 0.1,
  totalExact: 0.2,
  totalNear: 0.1,
  name: 0.35,
} as const;

export const MAX_CANDIDATES = 3;

export function scoreEvidence(evidence: Evidence): number {
  const level = (match: 'exact' | 'near' | null, exact: number, near: number) =>
    match === 'exact' ? exact : match === 'near' ? near : 0;
  const score =
    (evidence.code ? SCORE_WEIGHTS.code : 0) +
    level(evidence.number, SCORE_WEIGHTS.numberExact, SCORE_WEIGHTS.numberNear) +
    level(evidence.total, SCORE_WEIGHTS.totalExact, SCORE_WEIGHTS.totalNear) +
    SCORE_WEIGHTS.name * evidence.name;
  return Math.round(score * 1000) / 1000;
}

/** Indices réunis pour une carte, quelle que soit la piste qui l'a trouvée. */
export function evidenceFor(
  card: IndexedCard,
  set: IndexedSet,
  query: CandidateQuery,
  reading: NameReading,
  codeSetIds: ReadonlySet<string>,
): Evidence {
  return {
    code: codeSetIds.has(card.setId),
    number: query.number && numberMatch(card, query.number),
    total: query.number && totalMatch(set, query.number),
    name: nameSimilarity(card.key, reading, card.head),
  };
}

/**
 * Les `limit` meilleures cartes pour une lecture. Pistes réunies :
 * - code + numéro (E5-04), si le code a été lu et résolu (`codeSetIds`) ;
 * - numéro + total (E5-05) ;
 * - nom (E5-05).
 * Chaque carte trouvée est ensuite notée sur tous les indices. À score égal, une carte de
 * l'époque Wizards passe devant si le copyright date de 2003 ou avant ; puis le nom le plus
 * long (plus précis : « Arbok de la Team Rocket » plutôt que « Arbok ») ; puis l'extension
 * la plus récente (la collection compte surtout des cartes récentes).
 * L'époque ne change pas le score : elle départage seulement, car l'année est souvent mal
 * lue ou absente.
 */
export function rankCandidates(
  index: CardIndex,
  query: CandidateQuery,
  codeSetIds: readonly string[] = [],
  limit = MAX_CANDIDATES,
): CardCandidate[] {
  const reading = toNameReading(query.name, query.nameText);
  const codeSets = new Set(query.setCode ? withGallerySets(index, codeSetIds) : []);

  const pool = new Map<string, IndexedCard>();
  const add = (cards: IndexedCard[]) => cards.forEach((card) => pool.set(card.id, card));
  if (query.number) {
    add(findByCodeAndNumber(index, codeSets, query.number));
    add(findByNumberAndTotal(index, query.number));
  }
  add(findByName(index, reading));

  const candidates: CardCandidate[] = [];
  for (const card of pool.values()) {
    const set = index.sets.get(card.setId);
    if (!set) continue;
    const evidence = evidenceFor(card, set, query, reading, codeSets);
    candidates.push({ card, set, evidence, score: scoreEvidence(evidence) });
  }
  const wizards =
    query.copyrightYear != null && query.copyrightYear <= WIZARDS_LAST_YEAR
      ? (c: CardCandidate) => (index.wizardsSets.has(c.set.id) ? 1 : 0)
      : () => 0;
  return candidates
    .sort(
      (a, b) =>
        b.score - a.score ||
        wizards(b) - wizards(a) ||
        b.card.key.length - a.card.key.length ||
        b.set.order - a.set.order ||
        a.card.id.localeCompare(b.card.id),
    )
    .slice(0, limit);
}
