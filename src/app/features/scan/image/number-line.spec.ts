import { describe, expect, it } from 'vitest';

import {
  OLD_NUMBER_REGION,
  RECENT_NUMBER_REGION,
  flattenLine,
  interleaveLines,
  numberLineCandidates,
  numberLineRect,
} from './number-line';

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

  it("cherche le numéro d'une vieille carte en bas à droite", () => {
    const gray = card(w, h);
    // « 58/102 » : seulement à droite, entre 80 et 93 % de la largeur.
    for (let y = 955; y <= 968; y++) {
      for (let x = 160; x < 186; x++) if (Math.floor(x / 3) % 2 === 0) gray[y * w + x] = 20;
    }
    expect(numberLineCandidates(gray, w, h, 3, RECENT_NUMBER_REGION)).toEqual([]);
    const [line] = numberLineCandidates(gray, w, h, 3, OLD_NUMBER_REGION);
    expect(line.top).toBeGreaterThanOrEqual(951);
    expect(line.bottom).toBeLessThanOrEqual(972);
  });

  it('ignore le texte d’ambiance au-dessus du numéro des vieilles cartes', () => {
    const gray = card(w, h);
    writeLine(gray, w, 905, 920); // « NIV. 12 No. 25 », dans le cadre du texte
    expect(numberLineCandidates(gray, w, h, 3, OLD_NUMBER_REGION)).toEqual([]);
  });
});

describe('numberLineRect', () => {
  it('ajoute une marge verticale et prend la largeur du numéro', () => {
    const rect = numberLineRect({ top: 940, bottom: 959 }, 1000, 1000);
    expect(rect).toEqual({ x: 155, y: 929, width: 295, height: 42 });
  });

  it('prend la largeur du numéro des vieilles cartes, à droite', () => {
    const rect = numberLineRect({ top: 960, bottom: 971 }, 1000, 1000, OLD_NUMBER_REGION);
    expect(rect).toEqual({ x: 740, y: 952, width: 230, height: 28 });
  });

  it('reste dans la carte', () => {
    const rect = numberLineRect({ top: 990, bottom: 999 }, 1000, 1000);
    expect(rect.y + rect.height).toBe(1000);
  });
});

describe('interleaveLines', () => {
  const l = (top: number) => ({ top, bottom: top + 10 });

  it('alterne les lignes des deux régions, récentes d’abord', () => {
    const lines = interleaveLines([l(1), l(2), l(3)], [l(10)]);
    expect(lines.map((r) => r.line.top)).toEqual([1, 10, 2, 3]);
    expect(lines[1].region).toBe(OLD_NUMBER_REGION);
    expect(lines[0].region).toBe(RECENT_NUMBER_REGION);
  });

  it('commence par les anciennes sur une vieille carte', () => {
    const lines = interleaveLines([l(1)], [l(10), l(20)], true);
    expect(lines.map((r) => r.line.top)).toEqual([10, 1, 20]);
    expect(lines[0].region).toBe(OLD_NUMBER_REGION);
  });

  it('ne renvoie rien sans ligne', () => {
    expect(interleaveLines([], [])).toEqual([]);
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
