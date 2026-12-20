/**
 * Outils de détection du bord de la carte sur une carte de bords (Canny) ou une image Lab.
 * Fonctions pures : la partie OpenCV est dans CardDetectorService.
 */

import { Corners, Point, orderCorners, quadSize } from './card-geometry';

/** Image d'un octet par pixel (0 = rien, autre = bord ou masque). */
export interface ByteImage {
  data: Uint8Array;
  width: number;
  height: number;
}

/** Part du périmètre du quadrilatère qui passe sur un bord. */
export function edgeSupport(edges: ByteImage, corners: Point[]): number {
  let hits = 0;
  let samples = 0;
  for (let side = 0; side < 4; side++) {
    const a = corners[side];
    const b = corners[(side + 1) % 4];
    const length = distance(a, b);
    for (let k = 0; k < length; k += 2) {
      samples++;
      const x = Math.round(a.x + ((b.x - a.x) * k) / length);
      const y = Math.round(a.y + ((b.y - a.y) * k) / length);
      if (isEdge(edges, x, y)) hits++;
    }
  }
  return samples ? hits / samples : 0;
}

/** Nombre de coins à moins de `margin` (fraction du grand côté) du bord de l'image. */
export function cornersOnBorder(
  corners: Point[],
  width: number,
  height: number,
  margin = 0.01,
): number {
  const m = margin * Math.max(width, height);
  return corners.filter((p) => p.x < m || p.y < m || p.x > width - m || p.y > height - m).length;
}

/**
 * Recale chaque côté du quadrilatère sur le bord le plus extérieur trouvé dans une bande
 * autour de lui, ajuste une droite sur ces points puis recalcule les coins aux
 * intersections. Le bord extérieur est celui de la carte : à l'intérieur, l'illustration
 * et les cadres donnent d'autres bords parallèles qu'on ne veut pas.
 * Renvoie null si un côté n'a pas assez de points.
 */
export function refineQuad(
  edges: ByteImage,
  corners: Point[],
  bandFraction = 0.07,
): Corners | null {
  const center = {
    x: corners.reduce((s, p) => s + p.x, 0) / 4,
    y: corners.reduce((s, p) => s + p.y, 0) / 4,
  };
  const { width, height } = quadSize(corners);
  const band = Math.max(6, Math.round(bandFraction * Math.min(width, height)));
  const lines: Line[] = [];
  for (let side = 0; side < 4; side++) {
    const a = corners[side];
    const b = corners[(side + 1) % 4];
    const length = distance(a, b);
    if (length === 0) return null;
    // Normale tournée vers l'extérieur.
    let nx = -(b.y - a.y) / length;
    let ny = (b.x - a.x) / length;
    if (((a.x + b.x) / 2 - center.x) * nx + ((a.y + b.y) / 2 - center.y) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    // Pour chaque point d'échantillon du côté : décalages (le long de la normale) des bords.
    const samples: { px: number; py: number; offsets: number[] }[] = [];
    for (let k = 0.08; k <= 0.92; k += 0.02) {
      const px = a.x + (b.x - a.x) * k;
      const py = a.y + (b.y - a.y) * k;
      const offsets: number[] = [];
      for (let offset = -band; offset <= band; offset++) {
        if (isEdge(edges, Math.round(px + nx * offset), Math.round(py + ny * offset))) {
          offsets.push(offset);
        }
      }
      samples.push({ px, py, offsets });
    }
    // Un vrai bord est aligné : il apparaît au même décalage sur beaucoup d'échantillons. On
    // prend le plus extérieur des décalages bien soutenus (le bruit, lui, est dispersé).
    const offset = outermostAligned(
      samples.map((sample) => sample.offsets),
      band,
    );
    if (offset === null) return null;
    const kept: Point[] = [];
    for (const sample of samples) {
      const near = sample.offsets.filter((o) => Math.abs(o - offset) <= 3);
      if (near.length === 0) continue;
      const o = near.reduce((best, x) =>
        Math.abs(x - offset) < Math.abs(best - offset) ? x : best,
      );
      kept.push({ x: sample.px + nx * o, y: sample.py + ny * o });
    }
    if (kept.length < 8) return null;
    lines.push(fitLine(kept));
  }
  const result: Point[] = [];
  for (let side = 0; side < 4; side++) {
    const corner = intersect(lines[(side + 3) % 4], lines[side]);
    if (!corner) return null;
    result.push(corner);
  }
  return orderCorners(result);
}

/**
 * Distance de chaque pixel à la couleur du fond, estimée par la médiane d'une bande sur le
 * bord de l'image (Lab OpenCV 8 bits, 3 octets par pixel). `lightnessWeight` < 1 rend la
 * mesure peu sensible aux ombres. Résultat ×3, plafonné à 255.
 */
export function backgroundDistance(lab: ByteImage, lightnessWeight: number): Uint8Array {
  const { data, width, height } = lab;
  const band = Math.round(0.06 * Math.min(width, height));
  const l: number[] = [];
  const a: number[] = [];
  const b: number[] = [];
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (x >= band && x < width - band && y >= band && y < height - band) continue;
      const i = (y * width + x) * 3;
      l.push(data[i]);
      a.push(data[i + 1]);
      b.push(data[i + 2]);
    }
  }
  const bl = median(l);
  const ba = median(a);
  const bb = median(b);
  const out = new Uint8Array(width * height);
  for (let p = 0, i = 0; p < out.length; p++, i += 3) {
    const d = Math.hypot((data[i] - bl) * lightnessWeight, data[i + 1] - ba, data[i + 2] - bb);
    out[p] = Math.min(255, 3 * d);
  }
  return out;
}

/**
 * Décalage le plus extérieur soutenu par au moins la moitié des échantillons du côté le plus
 * soutenu (histogramme lissé sur ±2 px), ou null si aucun bord n'est assez soutenu.
 */
export function outermostAligned(offsetsPerSample: number[][], band: number): number | null {
  const size = 2 * Math.ceil(band) + 1;
  const shift = Math.ceil(band);
  const counts = new Array<number>(size).fill(0);
  for (const offsets of offsetsPerSample) {
    // Chaque échantillon compte une fois par décalage, même si le bord fait 2 px d'épaisseur.
    const seen = new Set<number>();
    for (const o of offsets) {
      for (let d = -2; d <= 2; d++) {
        const i = Math.round(o) + shift + d;
        if (i >= 0 && i < size) seen.add(i);
      }
    }
    seen.forEach((i) => counts[i]++);
  }
  const max = Math.max(...counts);
  if (max < offsetsPerSample.length * 0.3) return null;
  for (let i = size - 1; i >= 0; i--) {
    if (counts[i] >= max * 0.5) {
      // Sommet du pic qui commence ici, puis milieu de son plateau.
      let top = i;
      while (top > 0 && counts[top - 1] > counts[top]) top--;
      let low = top;
      while (low > 0 && counts[low - 1] === counts[top]) low--;
      return Math.round((low + top) / 2) - shift;
    }
  }
  return null;
}

interface Line {
  px: number;
  py: number;
  dx: number;
  dy: number;
}

/** Droite des moindres carrés orthogonaux (axe principal du nuage de points). */
function fitLine(points: Point[]): Line {
  const px = points.reduce((s, p) => s + p.x, 0) / points.length;
  const py = points.reduce((s, p) => s + p.y, 0) / points.length;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of points) {
    sxx += (p.x - px) ** 2;
    syy += (p.y - py) ** 2;
    sxy += (p.x - px) * (p.y - py);
  }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  return { px, py, dx: Math.cos(angle), dy: Math.sin(angle) };
}

function intersect(l1: Line, l2: Line): Point | null {
  const den = l1.dx * l2.dy - l1.dy * l2.dx;
  if (Math.abs(den) < 1e-6) return null;
  const t = ((l2.px - l1.px) * l2.dy - (l2.py - l1.py) * l2.dx) / den;
  return { x: l1.px + l1.dx * t, y: l1.py + l1.dy * t };
}

function isEdge(edges: ByteImage, x: number, y: number): boolean {
  return (
    x >= 0 && y >= 0 && x < edges.width && y < edges.height && edges.data[y * edges.width + x] !== 0
  );
}

function median(values: number[]): number {
  return values.sort((p, q) => p - q)[values.length >> 1];
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
