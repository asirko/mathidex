import { describe, expect, it } from 'vitest';

import { flattenLine, numberLineCandidates, numberLineRect } from './number-line';

/** Carte grise unie de `w` × `h`. */
function card(w: number, h: number, value = 180): Uint8Array {
  return new Uint8Array(w * h).fill(value);
}

/** Trace des « lettres » (traits verticaux alternés) sur les rangées [top, bottom]. */
function writeLine(gray: Uint8Array, w: number, top: number, bottom: number, step = 4): void {
  for (let y = top; y <= bottom; y++) {
    for (let x = 0; x < w; x++) if (Math.floor(x / step) % 2 === 0) gray[y * w + x] = 20;
  }
}

describe('numberLineCandidates', () => {
  const w = 200;
  const h = 1000;

  it('trouve la ligne de texte dans le bas de la carte', () => {
    const gray = card(w, h);
    writeLine(gray, w, 940, 960);
    const [line] = numberLineCandidates(gray, w, h);
    expect(line.top).toBeGreaterThanOrEqual(936);
    expect(line.top).toBeLessThanOrEqual(942);
    expect(line.bottom).toBeGreaterThanOrEqual(958);
    expect(line.bottom).toBeLessThanOrEqual(964);
  });

  it('classe les lignes de la plus contrastée à la moins contrastée', () => {
    const gray = card(w, h);
    writeLine(gray, w, 900, 915, 8); // illustrateur : traits plus espacés
    writeLine(gray, w, 945, 962, 3); // numéro
    const lines = numberLineCandidates(gray, w, h);
    expect(lines.length).toBe(2);
    expect(lines[0].top).toBeGreaterThan(930);
    expect(lines[1].top).toBeLessThan(920);
  });

  it('écarte une bande trop haute pour être une ligne de numéro', () => {
    const gray = card(w, h);
    writeLine(gray, w, 890, 990);
    expect(numberLineCandidates(gray, w, h)).toEqual([]);
  });

  it('ne trouve rien sur une carte unie', () => {
    expect(numberLineCandidates(card(w, h), w, h)).toEqual([]);
  });
});

describe('numberLineRect', () => {
  it('ajoute une marge verticale et prend la largeur du numéro', () => {
    const rect = numberLineRect({ top: 940, bottom: 959 }, 1000, 1000);
    expect(rect).toEqual({ x: 155, y: 929, width: 295, height: 42 });
  });

  it('reste dans la carte', () => {
    const rect = numberLineRect({ top: 990, bottom: 999 }, 1000, 1000);
    expect(rect.y + rect.height).toBe(1000);
  });
});

describe('flattenLine', () => {
  const w = 120;
  const h = 40;

  it('rend blanc un fond en dégradé et garde le texte sombre', () => {
    const gray = new Uint8Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) gray[y * w + x] = 100 + Math.round(x * 1.2);
    for (let y = 15; y < 25; y++) for (let x = 50; x < 54; x++) gray[y * w + x] = 10;
    const flat = flattenLine(gray, w, h);
    expect(flat[5 * w + 5]).toBeGreaterThan(200);
    expect(flat[5 * w + 110]).toBeGreaterThan(200);
    expect(flat[20 * w + 52]).toBeLessThan(60);
  });

  it('inverse un texte clair sur fond sombre', () => {
    const gray = new Uint8Array(w * h).fill(30);
    for (let y = 15; y < 25; y++) for (let x = 50; x < 54; x++) gray[y * w + x] = 240;
    const flat = flattenLine(gray, w, h);
    expect(flat[5 * w + 5]).toBeGreaterThan(200);
    expect(flat[20 * w + 52]).toBeLessThan(60);
  });
});
