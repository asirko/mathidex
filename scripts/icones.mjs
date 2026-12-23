// Génère les icônes de la PWA à partir de `design/icone-source.png` (1024×1024) :
//   - public/icons/icon-<n>.png      : tuile arrondie sur fond transparent (purpose « any ») ;
//   - public/icons/maskable-<n>.png  : fond plein, logo dans la zone sûre (purpose « maskable ») ;
//   - public/icons/apple-touch-icon.png : 180×180 opaque, iOS arrondit lui-même ;
//   - public/favicon.ico : 16, 32 et 48 px.
// Usage : npm run icones
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

import { encodeIco } from './icones/ico.mjs';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(racine, 'design/icone-source.png');
const dossier = join(racine, 'public/icons');

/** Tuile arrondie dans l'image source : bord extérieur compris. */
const TUILE = { left: 168, top: 168, size: 688, rayon: 118 };
/** Intérieur de la tuile, sans son liseré, prolongé en miroir pour les icônes masquables. */
const INTERIEUR = { left: 200, top: 200, size: 624 };
/** Le logo occupe ~590 px : 864 px le garde dans le cercle sûr (80 %) d'une icône masquable. */
const MASQUABLE = 864;

export const TAILLES_ANY = [48, 72, 96, 128, 144, 152, 192, 256, 384, 512];
export const TAILLES_MASQUABLES = [192, 512];
const TAILLES_ICO = [16, 32, 48];

const png = (image) => image.png({ compressionLevel: 9, adaptiveFiltering: true, effort: 10 });

/** Tuile détourée (coins transparents), en pleine résolution. */
async function tuile() {
  const { size, rayon } = TUILE;
  const masque = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
      `<rect width="${size}" height="${size}" rx="${rayon}" ry="${rayon}"/></svg>`,
  );
  return sharp(source)
    .extract({ left: TUILE.left, top: TUILE.top, width: size, height: size })
    .ensureAlpha()
    .composite([{ input: masque, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

/** Couleur moyenne d'un carré de `cote` px centré sur (x, y) dans l'image source. */
async function couleurMoyenne(x, y, cote = 24) {
  // `stats()` porte sur l'image d'entrée et ignorerait l'extraction : on moyenne les pixels.
  const data = await sharp(source)
    .extract({ left: x - cote / 2, top: y - cote / 2, width: cote, height: cote })
    .removeAlpha()
    .raw()
    .toBuffer();
  const somme = [0, 0, 0];
  for (let i = 0; i < data.length; i++) somme[i % 3] += data[i];
  return somme.map((s) => Math.round(s / (cote * cote)));
}

/**
 * Fond plein bord à bord : dégradé bilinéaire tiré des quatre coins de l'intérieur de la
 * tuile, sur lequel l'intérieur est posé avec un bord fondu (pas de liseré visible).
 */
async function masquable() {
  const { left, top, size } = INTERIEUR;
  const marge = 24;
  const coins = await Promise.all([
    couleurMoyenne(left + marge, top + marge),
    couleurMoyenne(left + size - marge, top + marge),
    couleurMoyenne(left + marge, top + size - marge),
    couleurMoyenne(left + size - marge, top + size - marge),
  ]);
  const fond = await sharp(Buffer.from(coins.flat()), { raw: { width: 2, height: 2, channels: 3 } })
    .resize(MASQUABLE, MASQUABLE, { kernel: 'linear' })
    .png()
    .toBuffer();

  const fondu = 16;
  const masque = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
      `<filter id="f"><feGaussianBlur stdDeviation="${fondu / 2}"/></filter>` +
      `<rect x="${fondu}" y="${fondu}" width="${size - 2 * fondu}" height="${size - 2 * fondu}" ` +
      `rx="${fondu * 4}" fill="#fff" filter="url(#f)"/></svg>`,
  );
  const interieur = await sharp(source)
    .extract({ left, top, width: size, height: size })
    .ensureAlpha()
    .composite([{ input: masque, blend: 'dest-in' }])
    .png()
    .toBuffer();
  const decalage = (MASQUABLE - size) / 2;
  return sharp(fond)
    .composite([{ input: interieur, left: decalage, top: decalage }])
    .png()
    .toBuffer();
}

async function ecrire(chemin, contenu) {
  await writeFile(chemin, contenu);
  console.log(`  ${chemin.slice(racine.length + 1)} (${(contenu.length / 1024).toFixed(1)} Kio)`);
}

async function main() {
  await mkdir(dossier, { recursive: true });
  const [imageTuile, imageMasquable] = await Promise.all([tuile(), masquable()]);
  const redimensionner = (image, n) => sharp(image).resize(n, n, { kernel: 'lanczos3' });

  for (const n of TAILLES_ANY) {
    await ecrire(
      join(dossier, `icon-${n}.png`),
      await png(redimensionner(imageTuile, n)).toBuffer(),
    );
  }
  for (const n of TAILLES_MASQUABLES) {
    await ecrire(
      join(dossier, `maskable-${n}.png`),
      await png(redimensionner(imageMasquable, n)).toBuffer(),
    );
  }
  await ecrire(
    join(dossier, 'apple-touch-icon.png'),
    await png(redimensionner(imageMasquable, 180).flatten()).toBuffer(),
  );
  const pngsIco = await Promise.all(
    TAILLES_ICO.map((n) => png(redimensionner(imageTuile, n)).toBuffer()),
  );
  await ecrire(join(racine, 'public/favicon.ico'), Buffer.from(encodeIco(pngsIco)));
}

await main();
