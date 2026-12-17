import { preprocess, PreprocessOptions } from './preprocess';

/** Rectangle en fractions de la carte (0–1). */
export interface Zone {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Ratio d'une carte Pokémon : 63 × 88 mm. */
export const CARD_RATIO = 63 / 88;

/** Largeur à laquelle on normalise la carte capturée, en pixels. */
export const CARD_WIDTH = 1260;

/** Zones par défaut, à ajuster avec la page de test. */
export const DEFAULT_ZONES = {
  /** Bas de la carte : numéro, code d'extension, illustrateur. */
  bottom: { x: 0, y: 0.9, width: 1, height: 0.09 } satisfies Zone,
  /** Haut de la carte : nom (et PV, filtrés par le parser). */
  name: { x: 0.04, y: 0.02, width: 0.7, height: 0.1 } satisfies Zone,
};

/** Rectangle source (pixels) dans l'image. */
export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Découpe `rect` dans `source` et le copie, agrandi de `scale`, dans un nouveau canvas.
 */
export function cropToCanvas(
  source: CanvasImageSource,
  rect: PixelRect,
  scale = 1,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(rect.width * scale));
  canvas.height = Math.max(1, Math.round(rect.height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D indisponible');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Normalise une image de carte à `CARD_WIDTH` de large, en gardant ses proportions. */
export function normalizeCard(source: CanvasImageSource, rect: PixelRect): HTMLCanvasElement {
  return cropToCanvas(source, rect, CARD_WIDTH / rect.width);
}

/** Rectangle en pixels d'une zone dans un canvas de carte. */
export function zoneToRect(card: HTMLCanvasElement, zone: Zone): PixelRect {
  return {
    x: Math.round(zone.x * card.width),
    y: Math.round(zone.y * card.height),
    width: Math.round(zone.width * card.width),
    height: Math.round(zone.height * card.height),
  };
}

/** Applique le prétraitement sur un canvas (en place) et renvoie le seuil utilisé. */
export function preprocessCanvas(
  canvas: HTMLCanvasElement,
  options: PreprocessOptions,
): { threshold: number | null; inverted: boolean } {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D indisponible');
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const result = preprocess(image.data, { ...options, width: canvas.width });
  image.data.set(result.rgba);
  ctx.putImageData(image, 0, 0);
  return { threshold: result.threshold, inverted: result.inverted };
}

/**
 * Rectangle (pixels de la vidéo) correspondant à un élément affiché par-dessus une vidéo
 * en `object-fit: cover`.
 */
export function overlayToVideoRect(video: HTMLVideoElement, overlay: HTMLElement): PixelRect {
  const videoBox = video.getBoundingClientRect();
  const overlayBox = overlay.getBoundingClientRect();
  const scale = Math.max(videoBox.width / video.videoWidth, videoBox.height / video.videoHeight);
  const offsetX = (videoBox.width - video.videoWidth * scale) / 2;
  const offsetY = (videoBox.height - video.videoHeight * scale) / 2;
  const x = (overlayBox.left - videoBox.left - offsetX) / scale;
  const y = (overlayBox.top - videoBox.top - offsetY) / scale;
  const width = overlayBox.width / scale;
  const height = overlayBox.height / scale;
  // On reste dans l'image.
  const clampedX = Math.max(0, x);
  const clampedY = Math.max(0, y);
  return {
    x: Math.round(clampedX),
    y: Math.round(clampedY),
    width: Math.round(Math.min(video.videoWidth - clampedX, width)),
    height: Math.round(Math.min(video.videoHeight - clampedY, height)),
  };
}
