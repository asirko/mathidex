/**
 * Comparaison approximative de textes lus par l'OCR. Fonctions pures.
 */

/** Minuscules, sans accents ni ponctuation : « Dracaufeu-ex » = « dracaufeuex ». */
export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

/** Distance d'édition (Levenshtein) : insertions, suppressions, substitutions. */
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

/**
 * Plus petite distance d'édition entre `pattern` et un morceau quelconque de `text`
 * (algorithme de Sellers : la correspondance peut commencer et finir n'importe où dans le
 * texte). Sert à retrouver un nom au milieu du bruit lu dans la zone du nom
 * (« pvdracaufeuex120 » contient « dracaufeu » à distance 0).
 */
export function substringDistance(text: string, pattern: string): number {
  if (!pattern) return 0;
  let previous = Array.from({ length: pattern.length + 1 }, (_, i) => i);
  let best = previous[pattern.length];
  for (let j = 1; j <= text.length; j++) {
    const current = [0];
    for (let i = 1; i <= pattern.length; i++) {
      current[i] = Math.min(
        previous[i] + 1,
        current[i - 1] + 1,
        previous[i - 1] + (pattern[i - 1] === text[j - 1] ? 0 : 1),
      );
    }
    best = Math.min(best, current[pattern.length]);
    previous = current;
  }
  return best;
}

/**
 * Nombre d'erreurs de lecture tolérées pour un nom de `length` lettres (normalisé).
 *
 * - Jusqu'à 4 lettres : aucune. Parmi les 4 582 noms français, les noms courts sont trop
 *   proches les uns des autres (« Abo », « Abra », « Absol ») : une erreur suffit à en
 *   désigner un autre.
 * - De 5 à 7 lettres : une (une lettre mal lue, « rn » pour « m », dernière lettre perdue).
 * - À partir de 8 lettres : deux. Tesseract fait environ une erreur pour 5 ou 6 lettres sur
 *   nos noms ; c'est la tolérance de `nameInText` du banc, qui retrouve 34 noms sur 41.
 *
 * Les accents ne comptent pas : ils sont retirés avant la comparaison.
 */
export function nameTolerance(length: number): number {
  if (length <= 4) return 0;
  return length <= 7 ? 1 : 2;
}

/** Ce que l'OCR a lu du nom, déjà normalisé (voir `normalizeName`). */
export interface NameReading {
  /** Nom isolé par le parser (« salameche »), vide s'il n'a rien trouvé. */
  name: string;
  /** Tout le texte lu dans la zone du nom, bruit compris. */
  text: string;
}

export function toNameReading(name: string | null, text = ''): NameReading {
  return { name: normalizeName(name ?? ''), text: normalizeName(text) };
}

/** Le nom lu, tronqué, doit garder au moins ce nombre de lettres pour être comparé. */
const MIN_TRUNCATED = 5;
/**
 * Un nom trouvé dans le texte brut est moins sûr qu'un nom isolé par le parser, sauf s'il
 * est plus long que lui : le parser coupe les noms à rallonge (« Arbok de la Team Rocket »
 * devient « Arbok »), le texte brut les garde entiers.
 */
const TEXT_FACTOR = 0.9;
/** Un nom tronqué ne prouve que le début du nom. */
const TRUNCATED_FACTOR = 0.9;
/**
 * Nom lu égal au premier mot du nom de la carte : le parser s'arrête aux petits mots
 * (« Balbuto de la Team Rocket » est lu « Balbuto »). Plus sûr qu'un simple début de nom,
 * moins qu'un nom complet, car « Balbuto » existe aussi seul.
 */
const HEAD_FACTOR = 0.8;
/** Au-dessous, un nom trop court risque d'apparaître par hasard dans le texte brut. */
const MIN_TEXT_KEY = 4;

/**
 * Ressemblance (0 à 1) entre un nom de carte normalisé (`key`) et la lecture de l'OCR.
 * 1 : nom identique. 0 : trop différent au regard de `nameTolerance`. On retient le meilleur
 * de trois indices :
 * - le nom isolé, à quelques erreurs près (« salarneche » pour « salameche ») ;
 * - le nom isolé mais tronqué (« dracau » pour « dracaufeu »), proportionnellement à la
 *   part du nom lue, ou égal au premier mot du nom (`head` : « balbuto » pour « Balbuto de
 *   la Team Rocket ») ;
 * - le nom retrouvé quelque part dans le texte brut de la zone.
 */
export function nameSimilarity(key: string, reading: NameReading, head = ''): number {
  if (!key) return 0;
  let best = 0;
  const { name, text } = reading;
  if (name) {
    const distance = editDistance(name, key);
    if (distance <= nameTolerance(key.length)) best = 1 - distance / key.length;
    else if (name.length >= MIN_TRUNCATED && name.length < key.length) {
      const prefix = editDistance(name, key.slice(0, name.length));
      if (prefix <= nameTolerance(name.length)) {
        best = Math.max(best, (TRUNCATED_FACTOR * (name.length - prefix)) / key.length);
      }
    }
    if (head.length >= MIN_TEXT_KEY && head.length < key.length) {
      const distance = editDistance(name, head);
      if (distance <= nameTolerance(head.length)) {
        best = Math.max(best, HEAD_FACTOR * (1 - distance / head.length));
      }
    }
  }
  if (text && key.length >= MIN_TEXT_KEY && best < 1) {
    const distance = substringDistance(text, key);
    if (distance <= nameTolerance(key.length)) {
      const factor = key.length > name.length ? 1 : TEXT_FACTOR;
      best = Math.max(best, factor * (1 - distance / key.length));
    }
  }
  return best;
}
