import type * as OpenCvModule from '@techstark/opencv-js';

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
} from './image/card-geometry';

export type OpenCv = typeof OpenCvModule;
type Mat = OpenCvModule.Mat;

/** Fichier servi par notre Hosting (voir angular.json et ADR 0013). */
export const OPENCV_URL = '/opencv/opencv.js';

/** Image RGBA (comme `ImageData`), sans dépendre du DOM : sert aussi dans un worker. */
export interface RgbaImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/**
 * Coins de la carte dans `image` (pixels de `image`, dans l'ordre de `orderCorners`), ou
 * null si rien de plausible. Ne touche pas au DOM : sert à la capture (CardDetectorService)
 * et au guidage en direct, dans un worker (ADR 0031).
 *
 * Plusieurs méthodes proposent des contours candidats : différence de couleur avec le fond
 * (estimé sur le bord de la photo) et contours fermés de la carte des bords. Chaque
 * candidat est recalé sur le bord extérieur le plus proche, puis on garde le plus grand
 * qui a des proportions de carte et dont le périmètre suit vraiment des bords.
 */
export function findCardCorners(cv: OpenCv, image: RgbaImage): Corners | null {
  const { width, height } = image;
  const mats: Mat[] = [];
  const track = <T extends Mat>(mat: T): T => {
    mats.push(mat);
    return mat;
  };
  try {
    const rgba = track(cv.matFromImageData(image as ImageData));
    const rgb = track(new cv.Mat());
    cv.cvtColor(rgba, rgb, cv.COLOR_RGBA2RGB);
    const blurredRgb = track(new cv.Mat());
    cv.GaussianBlur(rgb, blurredRgb, new cv.Size(7, 7), 0);
    const grayMat = track(new cv.Mat());
    cv.cvtColor(rgb, grayMat, cv.COLOR_RGB2GRAY);
    cv.GaussianBlur(grayMat, grayMat, new cv.Size(5, 5), 0);

    // Bords : niveaux de gris, plus saturation (la bordure argentée, peu saturée, se
    // détache bien d'un fond coloré comme le bois même quand leurs luminosités sont proches).
    const edges = track(new cv.Mat());
    cv.Canny(grayMat, edges, 40, 120);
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
          [backgroundMask(cv, labImage, weight, track), cv.RETR_EXTERNAL] as [Mat, number],
      ),
      [closedEdges, cv.RETR_LIST],
    ];

    let best: { corners: Point[]; area: number } | null = null;
    for (const [binary, mode] of sources) {
      for (const candidate of candidates(cv, binary, mode, track)) {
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
    return best ? orderCorners(best.corners) : null;
  } finally {
    mats.forEach((m) => m.delete());
  }
}

/** Pixels nettement différents du fond, nettoyés (ouverture puis fermeture). */
function backgroundMask(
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
function candidates(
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
        found.push({ corners: toQuad(cv, hull), contourArea });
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
function toQuad(cv: OpenCv, hull: Mat): Point[] {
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
