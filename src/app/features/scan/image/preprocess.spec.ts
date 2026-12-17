import { describe, expect, it } from 'vitest';
import {
  adaptiveBinarize,
  binarize,
  grayToRgba,
  otsuThreshold,
  preprocess,
  stretchContrast,
  toGrayscale,
} from './preprocess';

function rgba(pixels: [number, number, number][]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(pixels.length * 4);
  pixels.forEach(([r, g, b], i) => data.set([r, g, b, 255], i * 4));
  return data;
}

describe('toGrayscale', () => {
  it('convertit en luminance (Rec. 601)', () => {
    const gray = toGrayscale(
      rgba([
        [255, 255, 255],
        [0, 0, 0],
        [255, 0, 0],
      ]),
    );
    expect(Array.from(gray)).toEqual([255, 0, 76]);
  });
});

describe('stretchContrast', () => {
  it('étire les niveaux sur toute la plage 0–255', () => {
    const gray = new Uint8Array([100, 110, 120, 130, 140, 150]);
    const out = stretchContrast(gray, 0);
    expect(out[0]).toBe(0);
    expect(out[5]).toBe(255);
    expect(out[2]).toBeGreaterThan(80);
    expect(out[2]).toBeLessThan(140);
  });

  it('ne modifie pas une image uniforme', () => {
    const gray = new Uint8Array([90, 90, 90]);
    expect(Array.from(stretchContrast(gray))).toEqual([90, 90, 90]);
  });
});

describe('otsuThreshold', () => {
  it('sépare deux populations nettes', () => {
    const gray = new Uint8Array([...Array(50).fill(30), ...Array(50).fill(220)]);
    const t = otsuThreshold(gray);
    expect(t).toBeGreaterThanOrEqual(30);
    expect(t).toBeLessThan(220);
  });
});

describe('binarize', () => {
  it('met en noir ce qui est sous le seuil et en blanc le reste', () => {
    expect(Array.from(binarize(new Uint8Array([10, 200]), 100).pixels)).toEqual([0, 255]);
  });

  it('inverse automatiquement un texte clair sur fond sombre', () => {
    // 80 % de pixels sombres (fond) et 20 % de clairs (texte) → on inverse.
    const gray = new Uint8Array([...Array(80).fill(20), ...Array(20).fill(240)]);
    const result = binarize(gray, 128, 'auto');
    expect(result.inverted).toBe(true);
    expect(result.pixels[0]).toBe(255);
    expect(result.pixels[99]).toBe(0);
  });

  it("n'inverse pas un texte sombre sur fond clair", () => {
    const gray = new Uint8Array([...Array(20).fill(20), ...Array(80).fill(240)]);
    expect(binarize(gray, 128, 'auto').inverted).toBe(false);
  });
});

describe('preprocess', () => {
  it('enchaîne gris, contraste et binarisation et renvoie du RGBA', () => {
    const data = rgba([
      [20, 20, 20],
      [230, 230, 230],
      [230, 230, 230],
      [230, 230, 230],
    ]);
    const out = preprocess(data, { threshold: 'otsu' });
    expect(out.rgba.length).toBe(16);
    expect(out.rgba[0]).toBe(0);
    expect(out.rgba[4]).toBe(255);
    expect(out.rgba[3]).toBe(255);
    expect(out.threshold).not.toBeNull();
  });

  it('peut se limiter aux niveaux de gris', () => {
    const out = preprocess(rgba([[100, 100, 100]]), { threshold: 'none', contrast: false });
    expect(Array.from(out.rgba)).toEqual([100, 100, 100, 255]);
    expect(out.threshold).toBeNull();
  });
});

describe('grayToRgba', () => {
  it('duplique le gris dans les trois canaux, alpha opaque', () => {
    expect(Array.from(grayToRgba(new Uint8Array([7])))).toEqual([7, 7, 7, 255]);
  });
});

describe('adaptiveBinarize', () => {
  it('garde un texte sombre lisible sur deux fonds de luminosités différentes', () => {
    // Image 20 × 1 : moitié gauche claire (200) avec un pixel « texte » à 150,
    // moitié droite sombre (90) avec un pixel « texte » à 40.
    const gray = new Uint8Array(20);
    gray.fill(200, 0, 10);
    gray.fill(90, 10, 20);
    gray[5] = 150;
    gray[15] = 40;
    const out = adaptiveBinarize(gray, 20, 5);
    expect(out[5]).toBe(0);
    expect(out[15]).toBe(0);
    expect(out[2]).toBe(255);
    expect(out[17]).toBe(255);
    // Un seuil global aurait noirci tout le fond sombre.
    expect(binarize(gray, otsuThreshold(gray), 'never').pixels[17]).toBe(0);
  });
});
