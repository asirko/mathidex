import { Injectable, signal } from '@angular/core';

import { OPENCV_URL, OpenCv, findCardCorners } from './card-contour';
import { CARD_RATIO, CARD_WIDTH, cropToCanvas } from './image/card-zones';
import { Corners, orderCorners, scaleCorners, toPortrait } from './image/card-geometry';

export type DetectorState = 'idle' | 'loading' | 'ready' | 'error';

/** Taille max de l'image sur laquelle on cherche les contours (vitesse). */
const DETECTION_MAX_SIZE = 800;
/** Hauteur de la carte redressée, au ratio d'une carte. */
const CARD_HEIGHT = Math.round(CARD_WIDTH / CARD_RATIO);

/**
 * Phase 1 de la reconnaissance : trouver la carte sur la photo et la redresser.
 * OpenCV.js n'est chargé qu'au premier appel.
 */
@Injectable({ providedIn: 'root' })
export class CardDetectorService {
  readonly state = signal<DetectorState>('idle');
  readonly loadMs = signal<number | null>(null);
  readonly error = signal<string | null>(null);

  private cv: Promise<OpenCv> | null = null;

  warmUp(): Promise<OpenCv> {
    this.cv ??= this.load();
    return this.cv;
  }

  /**
   * Coins de la carte dans `source` (pixels de `source`), ou null si rien de plausible.
   * La recherche se fait sur une image réduite (voir `findCardCorners`).
   */
  async detect(source: HTMLCanvasElement): Promise<Corners | null> {
    const cv = await this.warmUp();
    const scale = Math.min(1, DETECTION_MAX_SIZE / Math.max(source.width, source.height));
    const small = cropToCanvas(
      source,
      { x: 0, y: 0, width: source.width, height: source.height },
      scale,
    );
    const image = small
      .getContext('2d', { willReadFrequently: true })
      ?.getImageData(0, 0, small.width, small.height);
    if (!image) throw new Error('Canvas 2D indisponible');
    const corners = findCardCorners(cv, image);
    return corners ? toPortrait(orderCorners(scaleCorners(corners, 1 / scale))) : null;
  }

  /** Redresse la carte délimitée par `corners` dans un canvas de taille normalisée. */
  async warp(source: HTMLCanvasElement, corners: Corners): Promise<HTMLCanvasElement> {
    const cv = await this.warmUp();
    const src = cv.imread(source);
    const dst = new cv.Mat();
    const from = cv.matFromArray(
      4,
      1,
      cv.CV_32FC2,
      corners.flatMap((p) => [p.x, p.y]),
    );
    const to = cv.matFromArray(4, 1, cv.CV_32FC2, [
      0,
      0,
      CARD_WIDTH,
      0,
      CARD_WIDTH,
      CARD_HEIGHT,
      0,
      CARD_HEIGHT,
    ]);
    const transform = cv.getPerspectiveTransform(from, to);
    try {
      cv.warpPerspective(src, dst, transform, new cv.Size(CARD_WIDTH, CARD_HEIGHT), cv.INTER_CUBIC);
      const canvas = document.createElement('canvas');
      cv.imshow(canvas, dst);
      return canvas;
    } finally {
      [src, dst, from, to, transform].forEach((m) => m.delete());
    }
  }

  private async load(): Promise<OpenCv> {
    this.state.set('loading');
    this.error.set(null);
    const start = performance.now();
    try {
      await loadScript(OPENCV_URL);
      const global = globalThis as unknown as { cv: OpenCv | Promise<OpenCv> };
      // Selon le build, `cv` est le module ou une promesse qui le fournit.
      const cv = await global.cv;
      if (!cv?.Mat) {
        await new Promise<void>((resolve) => {
          (cv as unknown as { onRuntimeInitialized: () => void }).onRuntimeInitialized = resolve;
        });
      }
      this.loadMs.set(performance.now() - start);
      this.state.set('ready');
      return cv;
    } catch (e) {
      this.cv = null;
      this.state.set('error');
      this.error.set(e instanceof Error ? e.message : String(e));
      throw e;
    }
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Impossible de charger ${src}`));
    document.head.appendChild(script);
  });
}
