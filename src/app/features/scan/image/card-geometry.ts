/**
 * Géométrie du quadrilatère d'une carte détectée sur une photo. Fonctions pures.
 */

import { CARD_RATIO } from './card-zones';

export interface Point {
  x: number;
  y: number;
}

/** Coins dans l'ordre : haut-gauche, haut-droit, bas-droit, bas-gauche. */
export type Corners = [Point, Point, Point, Point];

/** Tolérance sur le ratio largeur/hauteur (perspective d'une photo prise de biais, coins arrondis). */
const RATIO_TOLERANCE = 0.15;
/** Part minimale de l'image occupée par la carte. */
export const MIN_AREA_FRACTION = 0.04;

/** Range 4 points dans l'ordre haut-gauche, haut-droit, bas-droit, bas-gauche. */
export function orderCorners(points: Point[]): Corners {
  if (points.length !== 4) throw new Error('Il faut exactement 4 coins');
  const bySum = [...points].sort((a, b) => a.x + a.y - (b.x + b.y));
  const byDiff = [...points].sort((a, b) => a.y - a.x - (b.y - b.x));
  return [bySum[0], byDiff[0], bySum[3], byDiff[3]];
}

/** Largeur et hauteur moyennes des côtés opposés. */
export function quadSize([tl, tr, br, bl]: Point[]): { width: number; height: number } {
  return {
    width: Math.round((distance(tl, tr) + distance(bl, br)) / 2),
    height: Math.round((distance(tl, bl) + distance(tr, br)) / 2),
  };
}

/** Aire (formule du lacet). */
export function quadArea(points: Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

/**
 * Si la carte est couchée (plus large que haute), fait tourner l'ordre des coins d'un
 * quart de tour pour obtenir une carte verticale. Elle peut alors être à l'envers : à
 * traiter plus tard si besoin.
 */
export function toPortrait(corners: Corners): Corners {
  const { width, height } = quadSize(corners);
  if (width <= height) return corners;
  const [tl, tr, br, bl] = corners;
  return [bl, tl, tr, br];
}

/** Le quadrilatère ressemble-t-il à une carte (proportions, taille) ? */
export function isCardLike(corners: Point[], imageArea: number): boolean {
  const { width, height } = quadSize(corners);
  if (width === 0 || height === 0) return false;
  const ratio = Math.min(width, height) / Math.max(width, height);
  return (
    Math.abs(ratio - CARD_RATIO) <= RATIO_TOLERANCE &&
    quadArea(corners) >= imageArea * MIN_AREA_FRACTION
  );
}

export function scaleCorners<T extends Point[]>(corners: T, factor: number): T {
  return corners.map((p) => ({ x: p.x * factor, y: p.y * factor })) as T;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
