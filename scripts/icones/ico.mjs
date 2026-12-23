// Encodage d'un fichier .ico à partir d'images PNG (format « PNG embarqué », lu par tous les
// navigateurs actuels). Fonctions pures, sans dépendance.

const ENTETE = 6;
const ENTREE = 16;

/**
 * Lit la largeur et la hauteur d'un PNG (bloc IHDR).
 * @param {Uint8Array} png
 * @returns {{ width: number, height: number }}
 */
export function pngSize(png) {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.length < 24 || signature.some((octet, i) => png[i] !== octet)) {
    throw new Error('Image PNG attendue');
  }
  const vue = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { width: vue.getUint32(16), height: vue.getUint32(20) };
}

/**
 * Assemble des PNG (≤ 256 px de côté) en un seul fichier .ico.
 * @param {Uint8Array[]} pngs
 * @returns {Uint8Array}
 */
export function encodeIco(pngs) {
  if (pngs.length === 0) throw new Error('Au moins une image est nécessaire');
  const total = ENTETE + ENTREE * pngs.length + pngs.reduce((s, p) => s + p.length, 0);
  const ico = new Uint8Array(total);
  const vue = new DataView(ico.buffer);
  vue.setUint16(0, 0, true); // réservé
  vue.setUint16(2, 1, true); // type : icône
  vue.setUint16(4, pngs.length, true);

  let decalage = ENTETE + ENTREE * pngs.length;
  pngs.forEach((png, i) => {
    const { width, height } = pngSize(png);
    if (width > 256 || height > 256)
      throw new Error(`Image trop grande pour un .ico : ${width}×${height}`);
    const entree = ENTETE + ENTREE * i;
    ico[entree] = width === 256 ? 0 : width; // 0 signifie 256
    ico[entree + 1] = height === 256 ? 0 : height;
    ico[entree + 2] = 0; // pas de palette
    ico[entree + 3] = 0; // réservé
    vue.setUint16(entree + 4, 1, true); // plans
    vue.setUint16(entree + 6, 32, true); // bits par pixel
    vue.setUint32(entree + 8, png.length, true);
    vue.setUint32(entree + 12, decalage, true);
    ico.set(png, decalage);
    decalage += png.length;
  });
  return ico;
}
