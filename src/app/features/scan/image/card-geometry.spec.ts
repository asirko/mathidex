import { describe, expect, it } from 'vitest';
import {
  Corners,
  Point,
  isCardLike,
  orderCorners,
  quadArea,
  quadSize,
  scaleCorners,
  toPortrait,
} from './card-geometry';

const P = (x: number, y: number): Point => ({ x, y });

// Carte droite, 630 × 880, décalée de (100, 50).
const upright: Corners = [P(100, 50), P(730, 50), P(730, 930), P(100, 930)];

describe('orderCorners', () => {
  it('range les coins dans l’ordre haut-gauche, haut-droit, bas-droit, bas-gauche', () => {
    const shuffled = [upright[2], upright[0], upright[3], upright[1]];
    expect(orderCorners(shuffled)).toEqual(upright);
  });

  it('gère une carte légèrement inclinée', () => {
    const tilted = [P(120, 40), P(740, 80), P(700, 950), P(80, 910)];
    const [tl, tr, br, bl] = orderCorners([tilted[3], tilted[1], tilted[0], tilted[2]]);
    expect([tl, tr, br, bl]).toEqual(tilted);
  });
});

describe('quadSize et quadArea', () => {
  it('mesure largeur, hauteur et aire', () => {
    expect(quadSize(upright)).toEqual({ width: 630, height: 880 });
    expect(quadArea(upright)).toBe(630 * 880);
  });
});

describe('toPortrait', () => {
  it('laisse une carte déjà verticale', () => {
    expect(toPortrait(upright)).toEqual(upright);
  });

  it('fait pivoter une carte couchée pour qu’elle soit verticale', () => {
    const lying: Corners = [P(0, 0), P(880, 0), P(880, 630), P(0, 630)];
    const portrait = toPortrait(lying);
    expect(quadSize(portrait)).toEqual({ width: 630, height: 880 });
  });
});

describe('isCardLike', () => {
  it('accepte une carte qui occupe une bonne part de l’image', () => {
    expect(isCardLike(upright, 1000 * 1000)).toBe(true);
  });

  it('refuse un quadrilatère trop petit', () => {
    expect(isCardLike(scaleCorners(upright, 0.2), 1000 * 1000)).toBe(false);
  });

  it('refuse un carré ou un rectangle trop allongé', () => {
    expect(isCardLike([P(0, 0), P(800, 0), P(800, 800), P(0, 800)], 1000 * 1000)).toBe(false);
    expect(isCardLike([P(0, 0), P(300, 0), P(300, 900), P(0, 900)], 1000 * 1000)).toBe(false);
  });
});

describe('scaleCorners', () => {
  it('multiplie les coordonnées', () => {
    expect(scaleCorners([P(10, 20)], 2)).toEqual([P(20, 40)]);
  });
});
