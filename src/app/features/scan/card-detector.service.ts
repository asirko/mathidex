import { Injectable, signal } from '@angular/core';
import type * as OpenCvModule from '@techstark/opencv-js';

import { CARD_RATIO, CARD_WIDTH, cropToCanvas } from './image/card-zones';
import { Corners, Point, isCardLike, orderCorners, quadArea, scaleCorners, toPortrait } from './image/card-geometry';

type OpenCv = typeof OpenCvModule;
type Mat = OpenCvModule.Mat;

export type DetectorState = 'idle' | 'loading' | 'ready' | 'error';

/** Fichier servi par notre Hosting (voir angular.json et ADR 0013). */
const OPENCV_URL = '/opencv/opencv.js';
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

  /** Coins de la carte dans `source` (pixels de `source`), ou null si rien de plausible. */
  async detect(source: HTMLCanvasElement): Promise<Corners | null> {
    const cv = await this.warmUp();
    const scale = Math.min(1, DETECTION_MAX_SIZE / Math.max(source.width, source.height));
    const small = cropToCanvas(source, { x: 0, y: 0, width: source.width, height: source.height }, scale);
    const imageArea = small.width * small.height;

    const mats: Mat[] = [];
    const track = <T extends Mat>(mat: T): T => {
      mats.push(mat);
      return mat;
    };
    try {
      const rgba = track(cv.imread(small));
      const gray = track(new cv.Mat());
      cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY);
      const blurred = track(new cv.Mat());
      cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);

      // Deux façons de trouver les bords : contours (Canny) puis, en repli, seuillage d'Otsu.
      const edges = track(new cv.Mat());
      cv.Canny(blurred, edges, 40, 120);
      const kernel = track(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3)));
      cv.dilate(edges, edges, kernel, new cv.Point(-1, -1), 2);

      const thresholded = track(new cv.Mat());
      cv.threshold(blurred, thresholded, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);

      for (const binary of [edges, thresholded]) {
        const found = this.findCardQuad(cv, binary, imageArea, track);
        if (found) return toPortrait(orderCorners(scaleCorners(found, 1 / scale)));
      }
      return null;
    } finally {
      mats.forEach((m) => m.delete());
    }
  }

  /** Redresse la carte délimitée par `corners` dans un canvas de taille normalisée. */
  async warp(source: HTMLCanvasElement, corners: Corners): Promise<HTMLCanvasElement> {
    const cv = await this.warmUp();
    const src = cv.imread(source);
    const dst = new cv.Mat();
    const from = cv.matFromArray(4, 1, cv.CV_32FC2, corners.flatMap((p) => [p.x, p.y]));
    const to = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, CARD_WIDTH, 0, CARD_WIDTH, CARD_HEIGHT, 0, CARD_HEIGHT]);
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

  /** Plus grand contour à 4 coins aux proportions d'une carte. */
  private findCardQuad(
    cv: OpenCv,
    binary: Mat,
    imageArea: number,
    track: <T extends Mat>(mat: T) => T,
  ): Point[] | null {
    const contours = new cv.MatVector();
    const hierarchy = track(new cv.Mat());
    try {
      cv.findContours(binary, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
      let best: Point[] | null = null;
      for (let i = 0; i < contours.size(); i++) {
        const contour = contours.get(i);
        try {
          if (cv.contourArea(contour) < imageArea * 0.08) continue;
          const quad = this.toQuad(cv, contour);
          if (quad && isCardLike(quad, imageArea) && (!best || quadArea(quad) > quadArea(best))) {
            best = quad;
          }
        } finally {
          contour.delete();
        }
      }
      return best;
    } finally {
      contours.delete();
    }
  }

  /** Approxime un contour par 4 points ; sinon, son rectangle englobant s'il est bien rempli. */
  private toQuad(cv: OpenCv, contour: Mat): Point[] | null {
    const approx = new cv.Mat();
    try {
      const perimeter = cv.arcLength(contour, true);
      cv.approxPolyDP(contour, approx, 0.02 * perimeter, true);
      if (approx.rows === 4 && cv.isContourConvex(approx)) {
        const d = approx.data32S;
        return [0, 1, 2, 3].map((i) => ({ x: d[i * 2], y: d[i * 2 + 1] }));
      }
      const rect = cv.minAreaRect(contour);
      const rectArea = rect.size.width * rect.size.height;
      if (rectArea > 0 && cv.contourArea(contour) / rectArea > 0.85) {
        return rotatedRectPoints(rect);
      }
      return null;
    } finally {
      approx.delete();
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

function rotatedRectPoints(rect: { center: Point; size: { width: number; height: number }; angle: number }): Point[] {
  const angle = (rect.angle * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const w = rect.size.width / 2;
  const h = rect.size.height / 2;
  return [
    [-w, -h],
    [w, -h],
    [w, h],
    [-w, h],
  ].map(([dx, dy]) => ({
    x: rect.center.x + dx * cos - dy * sin,
    y: rect.center.y + dx * sin + dy * cos,
  }));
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
