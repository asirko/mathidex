/**
 * Prétraitement d'image avant OCR : fonctions pures sur des tableaux de pixels,
 * indépendantes du DOM (testables, utilisables dans un Web Worker).
 */

export type ThresholdMode = 'otsu' | 'none' | number;
export type InvertMode = 'auto' | 'never';

export interface PreprocessOptions {
  /** Étirement du contraste (défaut : oui). */
  contrast?: boolean;
  /** Binarisation : seuil d'Otsu, aucune, ou seuil fixe 0–255 (défaut : Otsu). */
  threshold?: ThresholdMode;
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
export function preprocess(rgba: Uint8ClampedArray, options: PreprocessOptions = {}): PreprocessResult {
  const { contrast = true, threshold = 'otsu', invert = 'auto' } = options;
  let gray = toGrayscale(rgba);
  if (contrast) gray = stretchContrast(gray);
  if (threshold === 'none') {
    return { rgba: grayToRgba(gray), threshold: null, inverted: false };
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
