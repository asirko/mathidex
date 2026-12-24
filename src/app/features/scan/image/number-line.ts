/**
 * Ligne du numéro (« 033/182 ») en bas d'une carte redressée.
 *
 * Lue avec la zone basse entière, cette ligne est souvent ignorée par Tesseract : sa
 * segmentation la confond avec le fond texturé. On la localise donc nous-mêmes, puis on la
 * lit comme une ligne unique sur un fond aplani. Fonctions pures, sans DOM.
 */

/** Ligne de texte : rangées de pixels [top, bottom] dans la carte. */
export interface TextLine {
  top: number;
  bottom: number;
}

/**
 * Où chercher la ligne du numéro, en fractions de la carte : bande où mesurer le profil
 * (`top`, `bottom`, `left`, `right`) et largeur lue autour de la ligne trouvée (`crop`).
 */
export interface NumberRegion {
  top: number;
  bottom: number;
  left: number;
  right: number;
  crop: { left: number; right: number };
}

/** Cartes récentes : numéro en bas à gauche, juste après le cartouche du code d'extension. */
export const RECENT_NUMBER_REGION: NumberRegion = {
  top: 0.88,
  bottom: 0.995,
  left: 0.16,
  right: 0.31,
  crop: { left: 0.155, right: 0.45 },
};

/**
 * Vieilles cartes (Wizards, Neo…) : numéro en bas à droite (« 58/102 »), petit, suivi du
 * symbole de rareté, sous le cadre du texte d'ambiance (« NIV. 12 No. 25 ») qu'on évite.
 */
export const OLD_NUMBER_REGION: NumberRegion = {
  top: 0.935,
  bottom: 0.995,
  left: 0.8,
  right: 0.93,
  crop: { left: 0.74, right: 0.97 },
};


/** Hauteur d'une ligne de numéro plausible, en fractions de la hauteur de la carte. */
const LINE_MIN = 0.008;
const LINE_MAX = 0.035;

/**
 * Lignes de texte candidates, de la plus contrastée à la moins contrastée.
 *
 * Profil par rangée de la somme des écarts horizontaux (le texte en crée beaucoup) dans
 * la bande de `region`, lissé ; chaque pic s'étend tant qu'il dépasse 35 % de sa
 * hauteur. Les lignes trop fines ou trop hautes (bord de la carte, illustration) sont écartées.
 */
export function numberLineCandidates(
  gray: Uint8Array,
  width: number,
  height: number,
  max = 3,
  region: NumberRegion = RECENT_NUMBER_REGION,
): TextLine[] {
  const y0 = Math.round(region.top * height);
  const y1 = Math.round(region.bottom * height);
  const x0 = Math.round(region.left * width);
  const x1 = Math.round(region.right * width);
  const rows = y1 - y0;
  if (rows <= 0 || x1 - x0 < 2) return [];

  const raw = new Float64Array(rows);
  for (let r = 0; r < rows; r++) {
    const line = (y0 + r) * width;
    let sum = 0;
    for (let x = x0; x < x1 - 1; x++) sum += Math.abs(gray[line + x + 1] - gray[line + x]);
    raw[r] = sum;
  }
  const profile = smooth(raw, 3);

  const minHeight = Math.max(2, Math.round(LINE_MIN * height));
  const maxHeight = Math.round(LINE_MAX * height);
  const lines: TextLine[] = [];
  let firstPeak = 0;
  for (let attempt = 0; attempt < 6 && lines.length < max; attempt++) {
    let peak = 0;
    for (let r = 1; r < rows; r++) if (profile[r] > profile[peak]) peak = r;
    const value = profile[peak];
    if (value <= 0 || value < 0.3 * firstPeak) break;
    firstPeak ||= value;
    const limit = 0.35 * value;
    let top = peak;
    let bottom = peak;
    while (top > 0 && profile[top - 1] > limit) top--;
    while (bottom < rows - 1 && profile[bottom + 1] > limit) bottom++;
    profile.fill(0, Math.max(0, top - 3), Math.min(rows, bottom + 4));
    const size = bottom - top + 1;
    if (size >= minHeight && size <= maxHeight) lines.push({ top: y0 + top, bottom: y0 + bottom });
  }
  return lines;
}

/** Rectangle à lire autour d'une ligne (marge verticale de 35 % de sa hauteur). */
export function numberLineRect(
  line: TextLine,
  width: number,
  height: number,
  region: NumberRegion = RECENT_NUMBER_REGION,
) {
  const pad = Math.round(0.35 * (line.bottom - line.top + 1)) + 4;
  const top = Math.max(0, line.top - pad);
  const bottom = Math.min(height, line.bottom + 1 + pad);
  const x = Math.round(region.crop.left * width);
  return { x, y: top, width: Math.round(region.crop.right * width) - x, height: bottom - top };
}

/** Ligne candidate et région (récente ou ancienne) où elle a été trouvée. */
export interface RegionLine {
  line: TextLine;
  region: NumberRegion;
}

/**
 * Ordre de lecture des lignes candidates des deux régions : on alterne (meilleure ligne des
 * récentes, meilleure des anciennes, deuxième des récentes…) pour ne pas lire toutes les
 * lignes d'une région avant d'essayer l'autre. `oldFirst` commence par les anciennes.
 */
export function interleaveLines(
  recent: readonly TextLine[],
  old: readonly TextLine[],
  oldFirst = false,
): RegionLine[] {
  const a = (oldFirst ? old : recent).map((line) => ({
    line,
    region: oldFirst ? OLD_NUMBER_REGION : RECENT_NUMBER_REGION,
  }));
  const b = (oldFirst ? recent : old).map((line) => ({
    line,
    region: oldFirst ? RECENT_NUMBER_REGION : OLD_NUMBER_REGION,
  }));
  const out: RegionLine[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) out.push(a[i]);
    if (i < b.length) out.push(b[i]);
  }
  return out;
}

/**
 * Prépare une ligne pour l'OCR : texte sombre (inversion si le fond est sombre), puis fond
 * aplani en divisant par un flou large. Les ombres, dégradés et textures disparaissent, le
 * texte reste ; le seuillage interne de Tesseract ne bascule plus le fond en noir.
 */
export function flattenLine(gray: Uint8Array, width: number, height: number): Uint8Array {
  const dark = median(gray) < 128;
  const src = dark ? gray.map((v) => 255 - v) : gray;
  const blur = boxBlur(src, width, height, Math.max(4, Math.round(height * 0.45)));
  const out = new Uint8Array(src.length);
  for (let i = 0; i < src.length; i++) {
    out[i] = Math.min(255, Math.round((src[i] / (blur[i] + 1)) * 255));
  }
  return out;
}

function smooth(values: Float64Array, radius: number): Float64Array {
  const out = new Float64Array(values.length);
  for (let i = 0; i < values.length; i++) {
    let sum = 0;
    let count = 0;
    for (let k = Math.max(0, i - radius); k <= Math.min(values.length - 1, i + radius); k++) {
      sum += values[k];
      count++;
    }
    out[i] = sum / count;
  }
  return out;
}

function median(values: Uint8Array): number {
  const histogram = new Uint32Array(256);
  for (const v of values) histogram[v]++;
  let acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += histogram[v];
    if (acc * 2 >= values.length) return v;
  }
  return 255;
}

/** Moyenne sur une fenêtre carrée (image intégrale), bords recadrés. */
function boxBlur(gray: Uint8Array, width: number, height: number, radius: number): Float64Array {
  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += gray[y * width + x];
      integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1] + row;
    }
  }
  const out = new Float64Array(gray.length);
  for (let y = 0; y < height; y++) {
    const ya = Math.max(0, y - radius);
    const yb = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const xa = Math.max(0, x - radius);
      const xb = Math.min(width, x + radius + 1);
      const sum =
        integral[yb * stride + xb] -
        integral[ya * stride + xb] -
        integral[yb * stride + xa] +
        integral[ya * stride + xa];
      out[y * width + x] = sum / ((yb - ya) * (xb - xa));
    }
  }
  return out;
}
