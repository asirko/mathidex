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
    if (afterCopyrightYear(text, match.index ?? 0)) continue;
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

/**
 * Numéro lu sur la seule ligne du numéro : on y tolère les erreurs typiques de la barre
 * oblique, sans risque de la confondre avec un autre texte de la carte.
 * « 045,182 » ou « 045|182 » (barre mal lue), « 0457182 » (barre lue « 7 » ou « 1 »).
 */
export function parseNumberLine(text: string): CardNumber | null {
  const direct = parseCardNumber(text);
  if (direct) return direct;
  const notCopyright = (m: RegExpMatchArray) => !afterCopyrightYear(text, m.index ?? 0);
  const separator = [
    ...text.matchAll(/(?<![0-9])([0-9]{1,3})\s*[,|]\s*([0-9]{2,3})(?![0-9])/g),
  ].find(notCopyright);
  const glued = [...text.matchAll(/(?<![0-9])([0-9]{3})[71]([0-9]{3})(?![0-9])/g)].find(
    notCopyright,
  );
  const match = separator ?? glued;
  if (!match) return null;
  return {
    localId: match[1],
    total: match[2],
    number: Number(match[1]),
    totalNumber: Number(match[2]),
  };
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

/**
 * Code lu dans le cartouche noir des cartes récentes (« PAL FR », « MEG FR ») : 3 lettres
 * (tous les codes imprimés depuis Écarlate et Violet), suivies de la langue en plus petit.
 * L'OCR colle souvent les mots (« PALFR ») ou ajoute une lettre au bord du cadre
 * (« IPALFR ») : dans un mot qui finit par la langue, le code est juste avant.
 */
export function parseBadgeCode(text: string): string | null {
  for (const word of text.toUpperCase().split(/[^A-Z]+/)) {
    if (word.length < 3) continue;
    const code = word.length >= 5 && /(FR|EN)$/.test(word) ? word.slice(-5, -2) : word.slice(0, 3);
    if (!NOT_SET_CODES.has(code)) return code;
  }
  return null;
}

/**
 * Code retenu parmi plusieurs lectures du cartouche : le plus fréquent, et à égalité celui
 * de la lecture la plus fiable (la première).
 */
export function voteBadgeCode(texts: readonly string[]): string | null {
  const counts = new Map<string, number>();
  for (const code of texts.map(parseBadgeCode)) {
    if (code) counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  let best: string | null = null;
  for (const [code, count] of counts) {
    if (!best || count > (counts.get(best) ?? 0)) best = code;
  }
  return best;
}

/**
 * Année de copyright la plus récente lue en bas de la carte (« ©1995, 96, 98 Nintendo …
 * ©1999 Wizards » → 1999, « ©2023 Pokémon » → 2023). Indique l'époque de la carte quand
 * son numéro est illisible. Un « Wizards » sans année lisible signifie 2003 au plus tard.
 */
export function parseCopyrightYear(text: string): number | null {
  const years = [...text.matchAll(/(?<![0-9])(199[5-9]|20[0-4][0-9])(?![0-9])/g)].map((m) =>
    Number(m[1]),
  );
  if (years.length) return Math.max(...years);
  return /wizard/i.test(text) ? WIZARDS_LAST_YEAR : null;
}

/** Dernière année où Wizards of the Coast éditait les cartes. */
export const WIZARDS_LAST_YEAR = 2003;

/** Mots qui accompagnent le nom en haut de la carte sans en faire partie. */
const NAME_NOISE = /\b(PV|HP|BASE|Pok[ée]mon de base|Pok[ée]mon|Niv\.?|Niveau|Stade\s*\d?)\b/gi;

/** Lignes à ignorer : stade et texte d'évolution (« Évolution de Reptincel », « Placez … sur … »). */
const SKIP_LINE = /volution|volue|placez|\bsur le\b|[NV]?IVEAU|Pok[ée]mon de base|Stade/i;

/** Suffixes courts qui font partie du nom. */
const NAME_SUFFIXES = new Set(['ex', 'EX', 'V', 'GX', 'VMAX', 'VSTAR']);

/**
 * Nom de la carte : sur chaque ligne plausible, on part du premier mot à majuscule et on
 * garde les mots suivants tant qu'ils ressemblent à la suite d'un nom (« Pikachu ex »,
 * « Dracaufeu obscur »). Les fragments courts (« PV » coupé, bruit) arrêtent le nom.
 * On retient le nom le plus long trouvé.
 */
export function parseCardName(text: string): string | null {
  let best: string | null = null;
  for (const line of text.split(/\r?\n/)) {
    if (SKIP_LINE.test(line)) continue;
    const cleaned = line
      .replace(NAME_NOISE, ' ')
      .replace(/[0-9]+/g, ' ')
      .replace(/[^\p{L}'’\-. ]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const name = extractName(cleaned.split(' '));
    if (name && (!best || name.length > best.length)) best = name;
  }
  return best;
}

function extractName(tokens: string[]): string | null {
  const clean = (t: string) => t.replace(/^[.\-'’]+|[.\-'’]+$/g, '');
  const words = tokens.map(clean).filter(Boolean);
  const start = words.findIndex((t) => /^\p{Lu}[\p{L}'’\-.]{2,}$/u.test(t));
  if (start < 0) return null;
  const parts = [words[start]];
  for (const word of words.slice(start + 1)) {
    if (NAME_SUFFIXES.has(word) || (word.length >= 4 && /^[\p{L}'’-]+$/u.test(word)))
      parts.push(word);
    else break;
  }
  return parts.join(' ');
}

/**
 * Le nombre qui commence à `index` suit-il une année de copyright ? Les vieilles cartes
 * portent « ©1995, 96, 98 Nintendo » sur la ligne du numéro : « 96, 98 » n'est pas « 96/98 ».
 * L'année est parfois tronquée (« 995. 96, ») ou suivie d'un simple espace : on refuse un
 * nombre précédé de 3 ou 4 chiffres, ou d'un « © », et d'au plus 3 signes. Un vrai numéro
 * suit plutôt un code, « No. 25 » (2 chiffres) ou rien.
 */
function afterCopyrightYear(text: string, index: number): boolean {
  return /(?:(?<![0-9])[0-9]{3,4}|©)[^0-9A-Za-z]{0,3}$/.test(
    text.slice(Math.max(0, index - 8), index),
  );
}

function countDigits(value: string): number {
  return (value.match(/[0-9]/g) ?? []).length;
}

function toDigits(value: string): string {
  return [...value].map((c) => DIGIT_LOOKALIKES[c] ?? c).join('');
}
