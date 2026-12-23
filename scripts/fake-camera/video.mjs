// Fonctions pures de la caméra simulée (E7-07) : ordre des photos, format de la vidéo,
// en-têtes Y4M et conversion RGB → YUV 4:2:0. Testées dans `video.spec.mjs`.

/** Formats d'une caméra arrière de tablette (1080p, selon l'orientation). */
export const ORIENTATIONS = {
  portrait: { width: 1080, height: 1920 },
  paysage: { width: 1920, height: 1080 },
};

export const DEFAULTS = {
  orientation: 'portrait',
  secondsPerPhoto: 3,
  fps: 1,
};

/** Garde les JPEG et les trie par nom (les noms des photos sont horodatés). */
export function orderPhotos(fileNames) {
  return fileNames
    .filter((name) => /\.jpe?g$/i.test(name))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/** Nombre d'images vidéo pour qu'une photo reste affichée `seconds` secondes. */
export function framesPerPhoto(seconds, fps) {
  if (!(seconds > 0) || !(fps > 0)) {
    throw new Error('La durée et la cadence doivent être positives.');
  }
  return Math.max(1, Math.round(seconds * fps));
}

/** Nom du fichier généré : il dépend des réglages, pour ne pas confondre deux vidéos. */
export function videoFileName({ width, height, secondsPerPhoto, fps }) {
  return `camera-${width}x${height}-${secondsPerPhoto}s-${fps}fps.y4m`;
}

/**
 * La vidéo est à refaire si elle n'existe pas ou si une photo est plus récente qu'elle.
 * @param {number | null} videoMtimeMs date de modification de la vidéo, null si absente
 * @param {number[]} photoMtimesMs dates de modification des photos
 */
export function needsRegeneration(videoMtimeMs, photoMtimesMs) {
  if (videoMtimeMs === null) return true;
  return photoMtimesMs.some((mtime) => mtime > videoMtimeMs);
}

/**
 * Lit les options de la ligne de commande (`--paysage`, `--portrait`, `--secondes=4`,
 * `--fps=2`, `--forcer`, `--url=…`).
 */
export function parseOptions(argv) {
  const options = { ...DEFAULTS, force: false, url: 'http://localhost:4200/ocr-test' };
  for (const arg of argv) {
    const [key, value] = arg.split('=', 2);
    switch (key) {
      case '--portrait':
      case '--paysage':
        options.orientation = key.slice(2);
        break;
      case '--secondes':
        options.secondsPerPhoto = positiveNumber(key, value);
        break;
      case '--fps':
        options.fps = positiveNumber(key, value);
        break;
      case '--forcer':
        options.force = true;
        break;
      case '--url':
        options.url = value;
        break;
      default:
        throw new Error(`Option inconnue : ${arg}`);
    }
  }
  return { ...options, ...ORIENTATIONS[options.orientation] };
}

function positiveNumber(key, value) {
  const n = Number(value);
  if (!(n > 0)) throw new Error(`${key} attend un nombre positif (reçu : ${value ?? 'rien'}).`);
  return n;
}

/**
 * En-tête d'un fichier YUV4MPEG2, lu par Chrome avec `--use-file-for-fake-video-capture`.
 * La cadence est écrite en fraction (ex. 1 i/s → `F1:1`, 0,5 i/s → `F1:2`).
 */
export function y4mHeader({ width, height, fps }) {
  if (width % 2 || height % 2) throw new Error('Largeur et hauteur doivent être paires (4:2:0).');
  const [num, den] = toFraction(fps);
  return `YUV4MPEG2 W${width} H${height} F${num}:${den} Ip A1:1 C420jpeg\n`;
}

export const Y4M_FRAME_HEADER = 'FRAME\n';

/** Taille en octets d'une image I420 (Y plein, U et V au quart). */
export function i420Size(width, height) {
  return width * height + 2 * (width / 2) * (height / 2);
}

function toFraction(fps) {
  if (Number.isInteger(fps)) return [fps, 1];
  if (Number.isInteger(1 / fps)) return [1, 1 / fps];
  const den = 1000;
  return [Math.round(fps * den), den];
}

/**
 * Convertit une image RGB (3 octets par pixel) en I420, BT.601 « vidéo » (16-235), comme
 * ffmpeg pour `yuv420p`. Les chromas sont la moyenne de chaque bloc de 2 × 2 pixels.
 * @param {Uint8Array} rgb
 */
export function rgbToI420(rgb, width, height) {
  const out = new Uint8Array(i420Size(width, height));
  const uOffset = width * height;
  const vOffset = uOffset + (width / 2) * (height / 2);
  for (let i = 0, p = 0; i < width * height; i++, p += 3) {
    const r = rgb[p];
    const g = rgb[p + 1];
    const b = rgb[p + 2];
    out[i] = ((66 * r + 129 * g + 25 * b + 128) >> 8) + 16;
  }
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (const [dx, dy] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ]) {
        const p = ((y + dy) * width + x + dx) * 3;
        r += rgb[p];
        g += rgb[p + 1];
        b += rgb[p + 2];
      }
      r = (r + 2) >> 2;
      g = (g + 2) >> 2;
      b = (b + 2) >> 2;
      const c = (y / 2) * (width / 2) + x / 2;
      out[uOffset + c] = clamp(((-38 * r - 74 * g + 112 * b + 128) >> 8) + 128);
      out[vOffset + c] = clamp(((112 * r - 94 * g - 18 * b + 128) >> 8) + 128);
    }
  }
  return out;
}

function clamp(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}
