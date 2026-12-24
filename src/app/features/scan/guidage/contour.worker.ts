/// <reference lib="webworker" />

/**
 * Guidage en direct (E7-06, ADR 0031) : cherche le contour de la carte sur les images
 * réduites du flux vidéo, hors du fil principal, pour que l'interface reste fluide.
 * OpenCV.js est chargé ici une seconde fois (le fil principal a le sien pour la capture).
 */

import { OPENCV_URL, OpenCv, findCardCorners } from '../card-contour';
import { DemandeAnalyse, ReponseWorker } from './contour.messages';
import { interieur, nettete } from './guidage';

let opencv: Promise<OpenCv> | null = null;

/**
 * Un worker de module n'a pas `importScripts` : on exécute le script UMD d'OpenCV comme un
 * script classique (`this` = la portée globale du worker), qui définit alors `cv`.
 */
async function chargerOpenCv(): Promise<OpenCv> {
  const reponse = await fetch(OPENCV_URL);
  if (!reponse.ok) throw new Error(`Impossible de charger ${OPENCV_URL}`);
  new Function(await reponse.text()).call(globalThis);
  const global = globalThis as unknown as { cv: OpenCv | Promise<OpenCv> };
  const cv = await global.cv;
  if (!cv?.Mat) {
    await new Promise<void>((resolve) => {
      (cv as unknown as { onRuntimeInitialized: () => void }).onRuntimeInitialized = resolve;
    });
  }
  return cv;
}

addEventListener('message', async ({ data }: MessageEvent<DemandeAnalyse>) => {
  const { image } = data;
  let reponse: ReponseWorker;
  try {
    opencv ??= chargerOpenCv();
    const cv = await opencv;
    const debut = performance.now();
    const { width, height } = image;
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas 2D indisponible');
    ctx.drawImage(image, 0, 0);
    const rgba = ctx.getImageData(0, 0, width, height);
    const coins = findCardCorners(cv, rgba);
    reponse = {
      type: 'mesure',
      coins,
      largeur: width,
      hauteur: height,
      nettete: coins ? nettete(niveauxDeGris(rgba.data), width, interieur(coins)) : 0,
      ms: performance.now() - debut,
    };
  } catch (e) {
    reponse = { type: 'erreur', message: e instanceof Error ? e.message : String(e) };
  } finally {
    image.close();
  }
  postMessage(reponse);
});

function niveauxDeGris(rgba: Uint8ClampedArray): Uint8Array {
  const gris = new Uint8Array(rgba.length / 4);
  for (let p = 0, i = 0; p < gris.length; p++, i += 4) {
    gris[p] = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8;
  }
  return gris;
}
