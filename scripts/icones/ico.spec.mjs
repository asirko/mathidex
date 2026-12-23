import { describe, expect, it } from 'vitest';

import { encodeIco, pngSize } from './ico.mjs';

/** En-tête PNG minimal (signature + IHDR) suffisant pour lire la taille. */
function fauxPng(width, height, extra = 0) {
  const png = new Uint8Array(33 + extra);
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const vue = new DataView(png.buffer);
  vue.setUint32(8, 13);
  png.set([0x49, 0x48, 0x44, 0x52], 12); // « IHDR »
  vue.setUint32(16, width);
  vue.setUint32(20, height);
  return png;
}

describe('pngSize', () => {
  it('lit la taille dans le bloc IHDR', () => {
    expect(pngSize(fauxPng(48, 32))).toEqual({ width: 48, height: 32 });
  });

  it('refuse ce qui n’est pas un PNG', () => {
    expect(() => pngSize(new Uint8Array(40))).toThrow('Image PNG attendue');
  });
});

describe('encodeIco', () => {
  it('écrit l’en-tête, une entrée par image et les données à la suite', () => {
    const petit = fauxPng(16, 16, 2);
    const grand = fauxPng(256, 256, 5);
    const ico = encodeIco([petit, grand]);
    const vue = new DataView(ico.buffer);

    expect(vue.getUint16(2, true)).toBe(1);
    expect(vue.getUint16(4, true)).toBe(2);
    expect(ico.length).toBe(6 + 32 + petit.length + grand.length);

    // Première entrée : 16×16, données juste après le répertoire.
    expect([ico[6], ico[7]]).toEqual([16, 16]);
    expect(vue.getUint16(6 + 6, true)).toBe(32);
    expect(vue.getUint32(6 + 8, true)).toBe(petit.length);
    expect(vue.getUint32(6 + 12, true)).toBe(38);

    // Seconde entrée : 256 s'écrit 0.
    expect([ico[22], ico[23]]).toEqual([0, 0]);
    expect(vue.getUint32(22 + 12, true)).toBe(38 + petit.length);
    expect(ico.slice(38 + petit.length)).toEqual(grand);
  });

  it('refuse une liste vide et une image de plus de 256 px', () => {
    expect(() => encodeIco([])).toThrow();
    expect(() => encodeIco([fauxPng(512, 512)])).toThrow('trop grande');
  });
});
