import { describe, expect, it } from 'vitest';

import {
  framesPerPhoto,
  i420Size,
  needsRegeneration,
  orderPhotos,
  parseOptions,
  rgbToI420,
  videoFileName,
  y4mHeader,
} from './video.mjs';

describe('orderPhotos', () => {
  it('garde les JPEG triés par nom', () => {
    expect(
      orderPhotos(['IMG2.jpg', 'notes.txt', 'IMG1_01.JPG', 'IMG1.jpeg', '.DS_Store', 'IMG10.jpg']),
    ).toEqual(['IMG1.jpeg', 'IMG10.jpg', 'IMG1_01.JPG', 'IMG2.jpg']);
  });
});

describe('framesPerPhoto', () => {
  it('répète la photo pour couvrir la durée', () => {
    expect(framesPerPhoto(3, 1)).toBe(3);
    expect(framesPerPhoto(3, 30)).toBe(90);
    expect(framesPerPhoto(2.5, 2)).toBe(5);
  });

  it('garde au moins une image', () => {
    expect(framesPerPhoto(1, 0.5)).toBe(1);
  });

  it('refuse une durée ou une cadence nulle', () => {
    expect(() => framesPerPhoto(0, 1)).toThrow();
    expect(() => framesPerPhoto(3, 0)).toThrow();
  });
});

describe('videoFileName', () => {
  it('dépend des réglages', () => {
    expect(videoFileName({ width: 1080, height: 1920, secondsPerPhoto: 3, fps: 1 })).toBe(
      'camera-1080x1920-3s-1fps.y4m',
    );
  });
});

describe('needsRegeneration', () => {
  it('refait la vidéo absente', () => {
    expect(needsRegeneration(null, [1])).toBe(true);
  });

  it('refait la vidéo plus ancienne qu’une photo', () => {
    expect(needsRegeneration(100, [50, 150])).toBe(true);
  });

  it('garde la vidéo à jour', () => {
    expect(needsRegeneration(200, [50, 150])).toBe(false);
  });
});

describe('parseOptions', () => {
  it('prend le portrait 1080 × 1920 par défaut', () => {
    expect(parseOptions([])).toMatchObject({
      orientation: 'portrait',
      width: 1080,
      height: 1920,
      secondsPerPhoto: 3,
      fps: 1,
      force: false,
      url: 'http://localhost:4200/ocr-test',
    });
  });

  it('lit les options', () => {
    expect(
      parseOptions(['--paysage', '--secondes=5', '--fps=2', '--forcer', '--url=http://x/']),
    ).toMatchObject({
      width: 1920,
      height: 1080,
      secondsPerPhoto: 5,
      fps: 2,
      force: true,
      url: 'http://x/',
    });
  });

  it('refuse une option inconnue ou une valeur invalide', () => {
    expect(() => parseOptions(['--carré'])).toThrow('Option inconnue');
    expect(() => parseOptions(['--secondes=abc'])).toThrow('nombre positif');
    expect(() => parseOptions(['--fps'])).toThrow('nombre positif');
  });
});

describe('y4mHeader', () => {
  it('écrit les dimensions, la cadence et le format 4:2:0', () => {
    expect(y4mHeader({ width: 1080, height: 1920, fps: 1 })).toBe(
      'YUV4MPEG2 W1080 H1920 F1:1 Ip A1:1 C420jpeg\n',
    );
  });

  it('écrit une cadence fractionnaire', () => {
    expect(y4mHeader({ width: 2, height: 2, fps: 0.5 })).toContain(' F1:2 ');
    expect(y4mHeader({ width: 2, height: 2, fps: 2.5 })).toContain(' F2500:1000 ');
  });

  it('refuse des dimensions impaires', () => {
    expect(() => y4mHeader({ width: 3, height: 2, fps: 1 })).toThrow();
  });
});

describe('rgbToI420', () => {
  it('a la taille d’une image I420', () => {
    expect(i420Size(4, 2)).toBe(12);
    expect(rgbToI420(new Uint8Array(4 * 2 * 3), 4, 2)).toHaveLength(12);
  });

  it('convertit le noir, le blanc et les couleurs primaires (BT.601 vidéo)', () => {
    const pixel = (r, g, b) =>
      Array.from(rgbToI420(new Uint8Array([r, g, b, r, g, b, r, g, b, r, g, b]), 2, 2));
    expect(pixel(0, 0, 0)).toEqual([16, 16, 16, 16, 128, 128]);
    expect(pixel(255, 255, 255)).toEqual([235, 235, 235, 235, 128, 128]);
    expect(pixel(255, 0, 0)).toEqual([82, 82, 82, 82, 90, 240]);
    expect(pixel(0, 0, 255)).toEqual([41, 41, 41, 41, 240, 110]);
  });

  it('moyenne les chromas de chaque bloc de 2 × 2', () => {
    // Deux pixels rouges et deux bleus : U et V à mi-chemin.
    const rgb = new Uint8Array([255, 0, 0, 0, 0, 255, 0, 0, 255, 255, 0, 0]);
    const [y0, y1, y2, y3, u, v] = rgbToI420(rgb, 2, 2);
    expect([y0, y1, y2, y3]).toEqual([82, 41, 41, 82]);
    expect(u).toBe(165);
    expect(v).toBe(175);
  });
});
