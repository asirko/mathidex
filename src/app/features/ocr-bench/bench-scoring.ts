/** Comparaison d'une lecture avec les valeurs attendues. Fonctions pures. */

import { ParsedCard } from '../scan/card-reader.service';

export interface Expected {
  name: string;
  localId: string;
  /** Nombre de cartes « officiel » de l'extension, celui imprimé après la barre. */
  total: number;
  /** Codes d'extension acceptés (officiel et localisé), vide pour les vieilles cartes. */
  codes: string[];
}

export interface Score {
  number: boolean;
  /** Le nom attendu se retrouve (à 1 ou 2 lettres près) quelque part dans le texte lu. */
  nameInText: boolean;
  /** null si la carte n'a pas de code d'extension attendu. */
  code: boolean | null;
  name: boolean;
}

/** Minuscules, sans accents ni ponctuation : « Dracaufeu-ex » = « Dracaufeu ex ». */
export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

/** Distance d'édition (Levenshtein). */
export function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length];
}

/** Le nom figure-t-il dans le texte, à quelques erreurs de lecture près ? */
export function nameInText(text: string, name: string): boolean {
  const haystack = normalizeName(text);
  const needle = normalizeName(name);
  if (!needle) return false;
  const tolerance = needle.length >= 8 ? 2 : 1;
  for (let length = needle.length - tolerance; length <= needle.length + tolerance; length++) {
    for (let i = 0; i + length <= haystack.length; i++) {
      if (editDistance(haystack.slice(i, i + length), needle) <= tolerance) return true;
    }
  }
  return false;
}

export function score(parsed: ParsedCard, expected: Expected, nameText = ''): Score {
  const expectedId = Number(expected.localId.replace(/\D/g, ''));
  const number =
    parsed.number !== null &&
    parsed.number.number === expectedId &&
    parsed.number.totalNumber === expected.total;
  const code =
    expected.codes.length === 0
      ? null
      : parsed.setCode !== null && expected.codes.includes(parsed.setCode);
  const name = parsed.name !== null && normalizeName(parsed.name) === normalizeName(expected.name);
  return { number, nameInText: nameInText(nameText, expected.name), code, name };
}
