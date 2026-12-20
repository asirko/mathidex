import { describe, expect, it } from 'vitest';

import {
  ByteImage,
  backgroundDistance,
  cornersOnBorder,
  edgeSupport,
  outermostAligned,
  refineQuad,
} from './card-edges';
import { Point } from './card-geometry';

/** Image vide de `w` × `h` où l'on trace des rectangles (contours d'un pixel). */
function canvas(w: number, h: number): ByteImage {
  return { data: new Uint8Array(w * h), width: w, height: h };
}

function strokeRect(img: ByteImage, x0: number, y0: number, x1: number, y1: number): void {
  for (let x = x0; x <= x1; x++) {
    img.data[y0 * img.width + x] = 255;
    img.data[y1 * img.width + x] = 255;
  }
  for (let y = y0; y <= y1; y++) {
    img.data[y * img.width + x0] = 255;
    img.data[y * img.width + x1] = 255;
  }
}

const rect = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  { x: x0, y: y0 },
  { x: x1, y: y0 },
  { x: x1, y: y1 },
  { x: x0, y: y1 },
];

describe('edgeSupport', () => {
  it('vaut 1 sur un contour tracé, 0 à côté', () => {
    const img = canvas(200, 200);
    strokeRect(img, 40, 30, 140, 170);
    expect(edgeSupport(img, rect(40, 30, 140, 170))).toBe(1);
    expect(edgeSupport(img, rect(60, 50, 120, 150))).toBe(0);
  });
});

describe('cornersOnBorder', () => {
  it("compte les coins collés au bord de l'image", () => {
    expect(cornersOnBorder(rect(0, 0, 200, 200), 200, 200)).toBe(4);
    expect(cornersOnBorder(rect(0, 20, 100, 160), 200, 200)).toBe(2);
    expect(cornersOnBorder(rect(20, 20, 120, 160), 200, 200)).toBe(0);
  });
});

describe('refineQuad', () => {
  it('recale un quadrilatère approximatif sur le bord extérieur de la carte', () => {
    const img = canvas(300, 400);
    strokeRect(img, 50, 60, 230, 310); // bord de la carte
    strokeRect(img, 62, 72, 218, 200); // cadre de l'illustration, à l'intérieur
    // Contour de départ un peu à l'intérieur, comme le donne un masque imprécis.
    const refined = refineQuad(img, rect(58, 68, 222, 300));
    expect(refined).not.toBeNull();
    const expected = rect(50, 60, 230, 310);
    refined?.forEach((p, i) => {
      expect(p.x).toBeCloseTo(expected[i].x, 0);
      expect(p.y).toBeCloseTo(expected[i].y, 0);
    });
  });

  it('renvoie null sans bord autour', () => {
    expect(refineQuad(canvas(300, 400), rect(50, 60, 230, 310))).toBeNull();
  });
});

describe('backgroundDistance', () => {
  it('distingue un objet du fond par sa couleur, peu par sa luminosité', () => {
    const w = 100;
    const h = 100;
    const lab = new Uint8Array(w * h * 3);
    for (let p = 0; p < w * h; p++) lab.set([180, 135, 150], p * 3); // bois
    const set = (x: number, y: number, v: number[]) => lab.set(v, (y * w + x) * 3);
    set(50, 50, [180, 128, 128]); // gris argenté : couleur différente
    set(50, 60, [120, 135, 150]); // ombre : même couleur, plus sombre
    const d = backgroundDistance({ data: lab, width: w, height: h }, 0.15);
    expect(d[0]).toBe(0);
    expect(d[50 * w + 50]).toBeGreaterThan(50);
    expect(d[60 * w + 50]).toBeLessThan(30);
  });
});

describe('outermostAligned', () => {
  it('prend le bord extérieur aligné et ignore le bruit dispersé', () => {
    // 20 échantillons : bord intérieur à -5, bord de la carte à +3, bruit isolé plus loin.
    const samples = Array.from({ length: 20 }, (_, i) => [
      -5,
      3,
      ...(i % 7 === 0 ? [9 + (i % 3)] : []),
    ]);
    expect(outermostAligned(samples, 12)).toBe(3);
  });

  it('renvoie null si aucun bord ne revient assez souvent', () => {
    const samples = Array.from({ length: 20 }, (_, i) => (i < 3 ? [i * 4 - 8] : []));
    expect(outermostAligned(samples, 12)).toBeNull();
  });
});
