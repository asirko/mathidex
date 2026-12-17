/**
 * Prétraitement d'image avant OCR : fonctions pures sur des tableaux de pixels,
 * indépendantes du DOM (testables, utilisables dans un Web Worker).
 */

export type ThresholdMode = 'otsu' | 'adaptive' | 'none' | number;
export type InvertMode = 'auto' | 'never';

export interface PreprocessOptions {
  /** Étirement du contraste (défaut : oui). */
  contrast?: boolean;
  /**
   * Binarisation : seuil d'Otsu (global), adaptatif (local, robuste aux fonds de couleurs
   * différentes), aucune, ou seuil fixe 0–255. Défaut : Otsu.
   */
  threshold?: ThresholdMode;
  /** Largeur de l'image en pixels : requise pour le seuil adaptatif. */
  width?: number;
  /** Inversion d'un texte clair sur fond sombre (défaut : auto). */
  invert?: InvertMode;
}

export interface PreprocessResult {
  rgba: Uint8ClampedArray;
  threshold: number | null;
  inverted: boolean;
}

/** RGBA → niveaux de gris (luminance Rec. 601). */
export function toGrayscale(rgba: Uint8ClampedArray): Uint8Array {
  const gray = new Uint8Array(rgba.length / 4);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = Math.round(0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]);
  }
  return gray;
}

/**
 * Étire linéairement les niveaux entre les percentiles `clip` et `1 - clip`
 * (ignore les pixels extrêmes, reflets ou ombres).
 */
export function stretchContrast(gray: Uint8Array, clip = 0.02): Uint8Array {
  const histogram = buildHistogram(gray);
  const cut = Math.floor(gray.length * clip);
  let low = 0;
  let high = 255;
  for (let acc = 0; low < 255; low++) {
    acc += histogram[low];
    if (acc > cut) break;
  }
  for (let acc = 0; high > 0; high--) {
    acc += histogram[high];
    if (acc > cut) break;
  }
  if (high <= low) return gray.slice();

  const scale = 255 / (high - low);
  const out = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i++) {
    out[i] = Math.max(0, Math.min(255, Math.round((gray[i] - low) * scale)));
  }
  return out;
}

/** Seuil d'Otsu : maximise la variance inter-classes. */
export function otsuThreshold(gray: Uint8Array): number {
  const histogram = buildHistogram(gray);
  const total = gray.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * histogram[i];

  let sumBackground = 0;
  let weightBackground = 0;
  let bestVariance = -1;
  let best = 127;
  for (let t = 0; t < 256; t++) {
    weightBackground += histogram[t];
    if (weightBackground === 0) continue;
    const weightForeground = total - weightBackground;
    if (weightForeground === 0) break;
    sumBackground += t * histogram[t];
    const meanBackground = sumBackground / weightBackground;
    const meanForeground = (sumAll - sumBackground) / weightForeground;
    const variance = weightBackground * weightForeground * (meanBackground - meanForeground) ** 2;
    if (variance > bestVariance) {
      bestVariance = variance;
      best = t;
    }
  }
  return best;
}

/**
 * Noir (0) sous le seuil, blanc (255) au-dessus. En mode `auto`, si le noir domine
 * (texte clair sur fond sombre), on inverse : Tesseract préfère un texte sombre sur fond clair.
 */
export function binarize(
  gray: Uint8Array,
  threshold: number,
  invert: InvertMode = 'auto',
): { pixels: Uint8Array; inverted: boolean } {
  const pixels = new Uint8Array(gray.length);
  let dark = 0;
  for (let i = 0; i < gray.length; i++) {
    const isDark = gray[i] <= threshold;
    pixels[i] = isDark ? 0 : 255;
    if (isDark) dark++;
  }
  const inverted = invert === 'auto' && dark > gray.length / 2;
  if (inverted) {
    for (let i = 0; i < pixels.length; i++) pixels[i] = 255 - pixels[i];
  }
  return { pixels, inverted };
}

/**
 * Seuillage adaptatif (Bradley-Roth) : un pixel est noir s'il est nettement plus sombre que la
 * moyenne de son voisinage (fenêtre carrée de `window` pixels). Calcul en O(n) avec une
 * image intégrale.
 */
export function adaptiveBinarize(
  gray: Uint8Array,
  width: number,
  window: number,
  sensitivity = 0.15,
): Uint8Array {
  const height = gray.length / width;
  const integral = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    for (let x = 0; x < width; x++) {
      rowSum += gray[y * width + x];
      integral[(y + 1) * (width + 1) + x + 1] = integral[y * (width + 1) + x + 1] + rowSum;
    }
  }
  const half = Math.max(1, Math.floor(window / 2));
  const out = new Uint8Array(gray.length);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - half);
    const y1 = Math.min(height - 1, y + half);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - half);
      const x1 = Math.min(width - 1, x + half);
      const count = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integral[(y1 + 1) * (width + 1) + x1 + 1] -
        integral[y0 * (width + 1) + x1 + 1] -
        integral[(y1 + 1) * (width + 1) + x0] +
        integral[y0 * (width + 1) + x0];
      out[y * width + x] = gray[y * width + x] * count < sum * (1 - sensitivity) ? 0 : 255;
    }
  }
  return out;
}

/** Niveaux de gris → RGBA opaque (pour un `ImageData`). */
export function grayToRgba(gray: Uint8Array): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(gray.length * 4);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    rgba[p] = rgba[p + 1] = rgba[p + 2] = gray[i];
    rgba[p + 3] = 255;
  }
  return rgba;
}

/** Chaîne complète : gris → contraste → binarisation. */
export function preprocess(
  rgba: Uint8ClampedArray,
  options: PreprocessOptions = {},
): PreprocessResult {
  const { contrast = true, threshold = 'otsu', invert = 'auto' } = options;
  let gray = toGrayscale(rgba);
  if (contrast) gray = stretchContrast(gray);
  if (threshold === 'none') {
    return { rgba: grayToRgba(gray), threshold: null, inverted: false };
  }
  if (threshold === 'adaptive') {
    if (!options.width) throw new Error('Largeur requise pour le seuil adaptatif');
    const height = gray.length / options.width;
    const pixels = adaptiveBinarize(gray, options.width, Math.max(15, Math.round(height / 2)));
    // Le seuil adaptatif marque en noir ce qui est plus sombre que son voisinage :
    // le texte clair sur fond sombre reste blanc, pas besoin d'inverser.
    return { rgba: grayToRgba(pixels), threshold: null, inverted: false };
  }
  const value = threshold === 'otsu' ? otsuThreshold(gray) : threshold;
  const { pixels, inverted } = binarize(gray, value, invert);
  return { rgba: grayToRgba(pixels), threshold: value, inverted };
}

function buildHistogram(gray: Uint8Array): Uint32Array {
  const histogram = new Uint32Array(256);
  for (const value of gray) histogram[value]++;
  return histogram;
}
