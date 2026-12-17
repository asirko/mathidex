/**
 * Analyse du texte lu par l'OCR sur une carte Pokémon française :
 * numéro « NNN/TTT », code d'extension (cartes récentes) et nom.
 * Fonctions pures, sans dépendance.
 */

export interface CardNumber {
  /** Numéro tel qu'imprimé, après correction OCR (ex. « 001 », « 58 », « TG05 »). */
  localId: string;
  /** Total tel qu'imprimé (ex. « 193 », « TG30 »). */
  total: string;
  /** Valeur numérique du numéro (sans préfixe). */
  number: number;
  /** Valeur numérique du total (sans préfixe). */
  totalNumber: number;
}

export interface BottomTextResult {
  number: CardNumber | null;
  setCode: string | null;
}

/** Caractères qu'on accepte dans un nombre lu par l'OCR, et leur chiffre probable. */
const DIGIT_LOOKALIKES: Record<string, string> = {
  O: '0',
  o: '0',
  Q: '0',
  D: '0',
  I: '1',
  l: '1',
  '|': '1',
  S: '5',
  s: '5',
  B: '8',
  Z: '2',
  z: '2',
};
const DIGITISH = '[0-9OoQDIl|SsBZz]';
const NUMBER_PATTERN = new RegExp(
  `(?<![0-9])(TG|GG|SV)?(${DIGITISH}{1,3})\\s*[/\\\\]\\s*(TG|GG|SV)?(${DIGITISH}{2,3})(?![0-9])`,
  'g',
);

/** Mots de 2 à 4 majuscules qui ne sont pas des codes d'extension. */
const NOT_SET_CODES = new Set(['FR', 'EN', 'PV', 'HP', 'TG', 'GG', 'SV']);

export function parseBottomText(text: string): BottomTextResult {
  return { number: parseCardNumber(text), setCode: parseSetCode(text) };
}

export function parseCardNumber(text: string): CardNumber | null {
  let best: { value: CardNumber; realDigits: number } | null = null;
  for (const match of text.matchAll(NUMBER_PATTERN)) {
    const [, prefix = '', rawId, totalPrefix = '', rawTotal] = match;
    const realDigits = countDigits(rawId) + countDigits(rawTotal);
    // Chaque partie doit contenir au moins un vrai chiffre : on ne devine pas « S/1B ».
    if (countDigits(rawId) === 0 || countDigits(rawTotal) === 0) continue;
    const id = toDigits(rawId);
    const total = toDigits(rawTotal);
    const value: CardNumber = {
      localId: prefix + id,
      total: totalPrefix + total,
      number: Number(id),
      totalNumber: Number(total),
    };
    if (!best || realDigits / (rawId.length + rawTotal.length) > best.realDigits) {
      best = { value, realDigits: realDigits / (rawId.length + rawTotal.length) };
    }
  }
  return best?.value ?? null;
}

export function parseSetCode(text: string): string | null {
  // 1. Code suivi de la langue : « PAL FR 001/193 ».
  const withLanguage = /(?:^|[^A-Z])([A-Z]{2,4})\s+(?:FR|EN)\b/.exec(text);
  if (withLanguage && !NOT_SET_CODES.has(withLanguage[1])) return withLanguage[1];

  // 2. Code juste avant le numéro : « BST 054/163 ».
  const beforeNumber = /(?:^|[^A-Z])([A-Z]{2,4})\s+(?:TG|GG)?[0-9OIlS]{1,3}\s*[/\\]/.exec(text);
  if (beforeNumber && !NOT_SET_CODES.has(beforeNumber[1])) return beforeNumber[1];

  // 3. Espaces perdus par l'OCR : « GPALFR004/193 ». Les codes récents font 3 lettres.
  const glued = /([A-Z]{3})(?:FR|EN)[0-9OIlS]{1,3}\s*[/\\]/.exec(text);
  if (glued && !NOT_SET_CODES.has(glued[1])) return glued[1];

  return null;
}

/** Mots qui accompagnent le nom en haut de la carte sans en faire partie. */
const NAME_NOISE = /\b(PV|HP|BASE|Pok[ée]mon de base|Pok[ée]mon|Niv\.?|Niveau|Stade\s*\d?|[ÉE]volution|[ÉE]volue de)\b/gi;

export function parseCardName(text: string): string | null {
  let best: string | null = null;
  for (const line of text.split(/\r?\n/)) {
    const cleaned = line
      .replace(NAME_NOISE, ' ')
      .replace(/[0-9]+/g, ' ')
      .replace(/[^\p{L}'’\-. ]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[.\-'’ ]+|[.\-'’ ]+$/g, '')
      // « PV » coupé par le bord de la zone : « Dracaufeu Pp », « Pikachu ex P' ».
      .replace(/\s+P[\p{L}]?[.\-'’]*$/u, '');
    // Un nom contient au moins 3 lettres consécutives.
    if (!/\p{L}{3,}/u.test(cleaned)) continue;
    if (!best || cleaned.length > best.length) best = cleaned;
  }
  return best;
}

function countDigits(value: string): number {
  return (value.match(/[0-9]/g) ?? []).length;
}

function toDigits(value: string): string {
  return [...value].map((c) => DIGIT_LOOKALIKES[c] ?? c).join('');
}
