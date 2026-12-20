import { Injectable, signal } from '@angular/core';
import type * as OpenCvModule from '@techstark/opencv-js';

import { CARD_RATIO, CARD_WIDTH, cropToCanvas } from './image/card-zones';
import {
  ByteImage,
  backgroundDistance,
  edgeSupport,
  refineQuad,
  cornersOnBorder,
} from './image/card-edges';
import {
  Corners,
  MIN_AREA_FRACTION,
  Point,
  isCardLike,
  orderCorners,
  quadArea,
  scaleCorners,
  toPortrait,
} from './image/card-geometry';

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

  /**
   * Coins de la carte dans `source` (pixels de `source`), ou null si rien de plausible.
   *
   * Plusieurs méthodes proposent des contours candidats : différence de couleur avec le fond
   * (estimé sur le bord de la photo) et contours fermés de la carte des bords. Chaque
   * candidat est recalé sur le bord extérieur le plus proche, puis on garde le plus grand
   * qui a des proportions de carte et dont le périmètre suit vraiment des bords.
   */
  async detect(source: HTMLCanvasElement): Promise<Corners | null> {
    const cv = await this.warmUp();
    const scale = Math.min(1, DETECTION_MAX_SIZE / Math.max(source.width, source.height));
    const small = cropToCanvas(
      source,
      { x: 0, y: 0, width: source.width, height: source.height },
      scale,
    );
    const width = small.width;
    const height = small.height;

    const mats: Mat[] = [];
    const track = <T extends Mat>(mat: T): T => {
      mats.push(mat);
      return mat;
    };
    try {
      const rgba = track(cv.imread(small));
      const rgb = track(new cv.Mat());
      cv.cvtColor(rgba, rgb, cv.COLOR_RGBA2RGB);
      const blurredRgb = track(new cv.Mat());
      cv.GaussianBlur(rgb, blurredRgb, new cv.Size(7, 7), 0);
      const gray = track(new cv.Mat());
      cv.cvtColor(rgb, gray, cv.COLOR_RGB2GRAY);
      cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);

      // Bords : niveaux de gris, plus saturation (la bordure argentée, peu saturée, se
      // détache bien d'un fond coloré comme le bois même quand leurs luminosités sont proches).
      const edges = track(new cv.Mat());
      cv.Canny(gray, edges, 40, 120);
      const hsv = track(new cv.Mat());
      cv.cvtColor(blurredRgb, hsv, cv.COLOR_RGB2HSV);
      const channels = new cv.MatVector();
      cv.split(hsv, channels);
      const saturation = track(channels.get(1).clone());
      channels.delete();
      cv.GaussianBlur(saturation, saturation, new cv.Size(5, 5), 0);
      const saturationEdges = track(new cv.Mat());
      cv.Canny(saturation, saturationEdges, 15, 45);
      cv.bitwise_or(edges, saturationEdges, edges);
      const edgeImage: ByteImage = { data: edges.data, width, height };

      const kernel = track(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3)));
      const support = track(new cv.Mat());
      cv.dilate(edges, support, kernel);
      const supportImage: ByteImage = { data: support.data, width, height };
      const closedEdges = track(new cv.Mat());
      cv.dilate(edges, closedEdges, kernel, new cv.Point(-1, -1), 2);

      const lab = track(new cv.Mat());
      cv.cvtColor(blurredRgb, lab, cv.COLOR_RGB2Lab);
      const labImage: ByteImage = { data: lab.data, width, height };
      const sources: [Mat, number][] = [
        ...[0, 0.15, 0.5].map(
          (weight) =>
            [this.backgroundMask(cv, labImage, weight, track), cv.RETR_EXTERNAL] as [Mat, number],
        ),
        [closedEdges, cv.RETR_LIST],
      ];

      let best: { corners: Point[]; area: number } | null = null;
      for (const [binary, mode] of sources) {
        for (const candidate of this.candidates(cv, binary, mode, track)) {
          const corners = refineQuad(edgeImage, candidate.corners) ?? candidate.corners;
          const area = quadArea(corners);
          // Part du quadrilatère réellement couverte par la forme trouvée.
          const fill = candidate.contourArea / quadArea(candidate.corners);
          if (
            isCardLike(corners, width * height) &&
            area < width * height * 0.9 &&
            fill > 0.7 &&
            // Le cadre entier de la photo (ou une table qui la traverse) touche le bord par 3 coins ou plus.
            cornersOnBorder(corners, width, height) < 3 &&
            edgeSupport(supportImage, corners) > 0.5 &&
            (!best || area > best.area)
          ) {
            best = { corners, area };
          }
        }
      }
      return best ? toPortrait(orderCorners(scaleCorners(best.corners, 1 / scale))) : null;
    } finally {
      mats.forEach((m) => m.delete());
    }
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

  /** Pixels nettement différents du fond, nettoyés (ouverture puis fermeture). */
  private backgroundMask(
    cv: OpenCv,
    lab: ByteImage,
    lightnessWeight: number,
    track: <T extends Mat>(mat: T) => T,
  ): Mat {
    const distance = track(
      cv.matFromArray(lab.height, lab.width, cv.CV_8UC1, backgroundDistance(lab, lightnessWeight)),
    );
    const mask = track(new cv.Mat());
    cv.threshold(distance, mask, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
    const small = track(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5)));
    const large = track(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(15, 15)));
    cv.morphologyEx(mask, mask, cv.MORPH_OPEN, small);
    cv.morphologyEx(mask, mask, cv.MORPH_CLOSE, large);
    return mask;
  }

  /** Quadrilatères approchant les grands contours de `binary` (enveloppe convexe). */
  private candidates(
    cv: OpenCv,
    binary: Mat,
    mode: number,
    track: <T extends Mat>(mat: T) => T,
  ): { corners: Point[]; contourArea: number }[] {
    const found: { corners: Point[]; contourArea: number }[] = [];
    const minArea = binary.rows * binary.cols * MIN_AREA_FRACTION;
    const contours = new cv.MatVector();
    const hierarchy = track(new cv.Mat());
    try {
      cv.findContours(binary, contours, hierarchy, mode, cv.CHAIN_APPROX_SIMPLE);
      for (let i = 0; i < contours.size(); i++) {
        const contour = contours.get(i);
        const hull = new cv.Mat();
        try {
          const contourArea = cv.contourArea(contour);
          if (contourArea < minArea) continue;
          cv.convexHull(contour, hull);
          found.push({ corners: this.toQuad(cv, hull), contourArea });
        } finally {
          contour.delete();
          hull.delete();
        }
      }
      return found;
    } finally {
      contours.delete();
    }
  }

  /** 4 coins d'une enveloppe convexe : approximation polygonale, sinon rectangle englobant. */
  private toQuad(cv: OpenCv, hull: Mat): Point[] {
    const approx = new cv.Mat();
    try {
      const perimeter = cv.arcLength(hull, true);
      for (const epsilon of [0.02, 0.04, 0.06, 0.09]) {
        cv.approxPolyDP(hull, approx, epsilon * perimeter, true);
        if (approx.rows === 4) {
          const d = approx.data32S;
          return orderCorners([0, 1, 2, 3].map((i) => ({ x: d[i * 2], y: d[i * 2 + 1] })));
        }
      }
      return orderCorners(rotatedRectPoints(cv.minAreaRect(hull)));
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

function rotatedRectPoints(rect: {
  center: Point;
  size: { width: number; height: number };
  angle: number;
}): Point[] {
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
