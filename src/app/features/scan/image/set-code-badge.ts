/**
 * Cartouche du code d'extension (« PAL FR », « MEG FR ») en bas à gauche des cartes récentes
 * (Écarlate et Violet, Méga-Évolution) : lettres blanches sur un rectangle noir, juste avant
 * le numéro. Lu avec la zone basse, il donne au mieux du bruit : Tesseract attend un texte
 * sombre sur fond clair. On le localise donc nous-mêmes, puis on l'inverse et on le binarise
 * avant de le lire seul. Fonctions pures, sans DOM.
 */

import { binarize, otsuThreshold, stretchContrast } from './preprocess';

/** Rectangle en pixels. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Bande où chercher le cartouche, en fractions de la carte redressée. */
export const BADGE_SEARCH = { top: 0.9, bottom: 0.99, left: 0.03, right: 0.25 } as const;

/**
 * Taille plausible du cartouche, en fractions de la carte (mesurée sur les images TCGdex :
 * environ 0,063 × 0,027), avec une large tolérance pour le redressement des photos.
 */
const BADGE_WIDTH = { min: 0.035, max: 0.1 } as const;
const BADGE_HEIGHT = { min: 0.015, max: 0.045 } as const;
/** Rapport largeur / hauteur : le cartouche est couché, la marque de règlement (« G ») non. */
const BADGE_RATIO = { min: 1.4, max: 3.4 } as const;
/** Part de pixels sombres dans le rectangle englobant : les lettres blanches sont fines. */
const BADGE_FILL = 0.5;

/**
 * Cartouche du code d'extension dans une carte redressée (niveaux de gris), ou null.
 *
 * Dans la bande `BADGE_SEARCH`, on seuille les pixels sombres (Otsu, puis des seuils plus bas
 * si le fond est foncé), puis on garde la plus grande composante connexe dont la taille, la
 * forme et le remplissage sont ceux d'un cartouche. Le texte (numéro, illustrateur) donne des
 * composantes trop petites ou trop creuses, la marque de règlement une forme trop haute.
 */
export function findSetCodeBadge(gray: Uint8Array, width: number, height: number): Box | null {
  const x0 = Math.round(BADGE_SEARCH.left * width);
  const x1 = Math.round(BADGE_SEARCH.right * width);
  const y0 = Math.round(BADGE_SEARCH.top * height);
  const y1 = Math.min(height, Math.round(BADGE_SEARCH.bottom * height));
  const w = x1 - x0;
  const h = y1 - y0;
  if (w < 4 || h < 4) return null;

  const region = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    region.set(gray.subarray((y0 + y) * width + x0, (y0 + y) * width + x1), y * w);
  }
  const otsu = otsuThreshold(region);
  const thresholds = [...new Set([otsu, Math.round(otsu * 0.7), 60].filter((t) => t > 0))];
  for (const threshold of thresholds) {
    const box = largestBadge(region, w, h, threshold, width, height);
    if (box) return { ...box, x: box.x + x0, y: box.y + y0 };
  }
  return null;
}

/**
 * Rectangle à lire à l'intérieur du cartouche : on retire le cadre (bordure noire et filet
 * blanc intérieur), qui serait lu comme des « I ». Quand le filet coupe la bordure du reste,
 * la composante trouvée est l'intérieur du filet : la marge, plus petite que l'espace autour
 * des lettres, convient aux deux cas.
 */
export function badgeTextRect(badge: Box): Box {
  const inset = Math.max(1, Math.round(badge.height * 0.12));
  return {
    x: badge.x + inset,
    y: badge.y + inset,
    width: Math.max(1, badge.width - 2 * inset),
    height: Math.max(1, badge.height - 2 * inset),
  };
}

/**
 * Versions de l'intérieur du cartouche à lire, de la plus fiable à la moins fiable. Lettres
 * blanches inversées en noir, contraste étiré, puis :
 * - binarisation « fine » (60 % du seuil d'Otsu) : seuls les cœurs des lettres restent noirs.
 *   Les lettres étroites et grasses du cartouche, floues sur une photo, ne s'empâtent plus
 *   (« PAR » ne devient plus une tache) ;
 * - niveaux de gris, que Tesseract binarise lui-même ;
 * - binarisation d'Otsu.
 * Aucune ne lit tout le banc ; leurs erreurs diffèrent, d'où un vote (`voteBadgeCode`).
 */
export function badgeVariants(gray: Uint8Array): Uint8Array[] {
  const inverted = stretchContrast(
    gray.map((v) => 255 - v),
    0.01,
  );
  const threshold = otsuThreshold(inverted);
  return [
    binarize(inverted, Math.round(threshold * THIN_THRESHOLD), 'never').pixels,
    inverted,
    binarize(inverted, threshold, 'never').pixels,
  ];
}

/** Part du seuil d'Otsu pour la binarisation « fine » (réglée au banc). */
const THIN_THRESHOLD = 0.6;

/** Composante sombre la plus grande qui a la forme d'un cartouche, ou null. */
function largestBadge(
  region: Uint8Array,
  w: number,
  h: number,
  threshold: number,
  cardWidth: number,
  cardHeight: number,
): Box | null {
  const labels = new Int32Array(w * h).fill(-1);
  const stack = new Int32Array(w * h);
  let best: (Box & { area: number }) | null = null;
  let label = 0;
  for (let start = 0; start < region.length; start++) {
    if (labels[start] >= 0 || region[start] > threshold) continue;
    let top = 0;
    stack[top++] = start;
    labels[start] = label;
    let count = 0;
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    while (top > 0) {
      const p = stack[--top];
      count++;
      const x = p % w;
      const y = (p - x) / w;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const push = (q: number) => {
        if (labels[q] < 0 && region[q] <= threshold) {
          labels[q] = label;
          stack[top++] = q;
        }
      };
      if (x > 0) push(p - 1);
      if (x < w - 1) push(p + 1);
      if (y > 0) push(p - w);
      if (y < h - 1) push(p + w);
    }
    label++;

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const plausible =
      bw >= BADGE_WIDTH.min * cardWidth &&
      bw <= BADGE_WIDTH.max * cardWidth &&
      bh >= BADGE_HEIGHT.min * cardHeight &&
      bh <= BADGE_HEIGHT.max * cardHeight &&
      bw / bh >= BADGE_RATIO.min &&
      bw / bh <= BADGE_RATIO.max &&
      count / (bw * bh) >= BADGE_FILL;
    if (plausible && (!best || bw * bh > best.area)) {
      best = { x: minX, y: minY, width: bw, height: bh, area: bw * bh };
    }
  }
  if (!best) return null;
  return { x: best.x, y: best.y, width: best.width, height: best.height };
}
