// Caméra simulée (E7-07, ADR 0020) : fabrique une vidéo Y4M à partir de `dataset/photos`
// puis lance un Chrome dédié qui la lit à la place de la caméra.
//
//   npm run fake-camera                      # portrait 1080 × 1920, 3 s par photo
//   npm run fake-camera -- --paysage         # 1920 × 1080
//   npm run fake-camera -- --secondes=5 --fps=2 --forcer --url=http://localhost:4200/
//   npm run fake-camera:video                # génère seulement la vidéo
//
// Chrome est cherché aux emplacements habituels ; sinon, donner son chemin dans CHROME_PATH.
// Rien ne sort de la machine : la vidéo reste dans `tmp/fake-camera/` (ignoré par git).
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, rename, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromeArgs, findChrome } from './fake-camera/chrome.mjs';
import {
  Y4M_FRAME_HEADER,
  framesPerPhoto,
  needsRegeneration,
  orderPhotos,
  parseOptions,
  rgbToI420,
  videoFileName,
  y4mHeader,
} from './fake-camera/video.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const photosDir = path.join(root, 'dataset', 'photos');
const outputDir = path.join(root, 'tmp', 'fake-camera');

async function main() {
  const args = process.argv.slice(2);
  const videoOnly = args.includes('--video-seulement');
  const options = parseOptions(args.filter((a) => a !== '--video-seulement'));
  const videoPath = await ensureVideo(options);
  if (videoOnly) return;
  await launchChrome(videoPath, options.url);
}

async function ensureVideo(options) {
  const photos = orderPhotos(await readdir(photosDir));
  if (photos.length === 0) throw new Error(`Aucune photo JPEG dans ${photosDir}.`);
  const videoPath = path.join(outputDir, videoFileName(options));
  const videoMtime = existsSync(videoPath) ? (await stat(videoPath)).mtimeMs : null;
  const photoMtimes = await Promise.all(
    photos.map(async (p) => (await stat(path.join(photosDir, p))).mtimeMs),
  );
  if (!options.force && !needsRegeneration(videoMtime, photoMtimes)) {
    console.log(`Vidéo à jour : ${path.relative(root, videoPath)}`);
    return videoPath;
  }
  await writeVideo(photos, videoPath, options);
  return videoPath;
}

async function writeVideo(photos, videoPath, { width, height, fps, secondsPerPhoto }) {
  // sharp décode les JPEG, applique l'orientation EXIF et redimensionne (ADR 0020).
  const { default: sharp } = await import('sharp');
  await mkdir(outputDir, { recursive: true });
  const partial = `${videoPath}.partiel`;
  const out = createWriteStream(partial);
  const write = async (chunk) => {
    if (!out.write(chunk)) await once(out, 'drain');
  };
  const repeat = framesPerPhoto(secondsPerPhoto, fps);
  console.log(
    `Fabrication de la vidéo ${width} × ${height} : ${photos.length} photos, ` +
      `${secondsPerPhoto} s chacune (${repeat} image(s) à ${fps} i/s)…`,
  );
  await write(y4mHeader({ width, height, fps }));
  for (const [index, photo] of photos.entries()) {
    const rgb = await sharp(path.join(photosDir, photo))
      .rotate()
      .resize(width, height, { fit: 'contain', background: { r: 32, g: 32, b: 32 } })
      .removeAlpha()
      .raw()
      .toBuffer();
    const frame = Buffer.concat([Buffer.from(Y4M_FRAME_HEADER), rgbToI420(rgb, width, height)]);
    for (let i = 0; i < repeat; i++) await write(frame);
    process.stdout.write(`\r  ${index + 1}/${photos.length} ${photo}`);
  }
  out.end();
  await once(out, 'finish');
  await rename(partial, videoPath);
  const sizeMb = Math.round((await stat(videoPath)).size / 1e6);
  console.log(`\nVidéo prête : ${path.relative(root, videoPath)} (${sizeMb} Mo)`);
}

async function launchChrome(videoPath, url) {
  const chrome = findChrome(process.platform, process.env, existsSync);
  await warnIfDevServerDown(url);
  const profileDir = await mkdtemp(path.join(os.tmpdir(), 'mathidex-fake-camera-'));
  console.log(`Lancement de Chrome (profil temporaire ${profileDir}) sur ${url}`);
  const child = spawn(chrome, chromeArgs({ profileDir, videoPath, url }), { stdio: 'ignore' });
  const cleanup = () => rm(profileDir, { recursive: true, force: true, maxRetries: 5 });
  process.on('SIGINT', () => child.kill());
  const [code] = await once(child, 'exit');
  await cleanup().catch(() => undefined);
  if (code) console.log(`Chrome s'est arrêté (code ${code}).`);
}

async function warnIfDevServerDown(url) {
  try {
    await fetch(url, { signal: AbortSignal.timeout(2000) });
  } catch {
    console.warn(`⚠ ${url} ne répond pas : lancer \`npm start\` dans un autre terminal.`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
