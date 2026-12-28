import { IMAGES_POKEMONTCG } from './images-pokemontcg';

/**
 * URL des images servies par le CDN de TCGdex (ADR 0007). L'API ne donne qu'une URL de
 * base, à compléter : `{base}/{qualité}.{format}` pour une carte, `{base}.{format}` pour un
 * logo ou un symbole d'extension.
 */

/** `high` : 600 × 825 px (détail) ; `low` : 245 × 337 px (listes, miniatures). */
export type TcgdexImageQuality = 'high' | 'low';
export type TcgdexImageFormat = 'webp' | 'png' | 'jpg';

/** Images de secours, quand TCGdex n'en a pas (ADR 0056). */
const POKEMONTCG = 'https://images.pokemontcg.io';

/** Image d'une carte ; `undefined` si on n'en connaît pas. Celles de pokemontcg.io sont en PNG. */
export function cardImageUrl(
  base: string | undefined,
  quality: TcgdexImageQuality = 'high',
  format: TcgdexImageFormat = 'webp',
): string | undefined {
  const clean = cleanBase(base);
  if (clean?.startsWith(`${POKEMONTCG}/`)) {
    return `${clean}${quality === 'high' ? '_hires' : ''}.png`;
  }
  return clean ? `${clean}/${quality}.${format}` : undefined;
}

/** Image de l'édition anglaise, prise faute d'image française (ADR 0054 et 0056). */
export function estImageAnglaise(url: string | null | undefined): boolean {
  return /^https:\/\/(assets\.tcgdex\.net\/en|images\.pokemontcg\.io)\//.test(url?.trim() ?? '');
}

/**
 * URL de base de l'image d'une carte chez pokemontcg.io, à compléter par `cardImageUrl` ;
 * `undefined` si la carte n'est pas dans la table de secours (ADR 0056).
 */
export function imagePokemontcg(id: string): string | undefined {
  const tiret = id.lastIndexOf('-');
  const extension = id.slice(0, tiret);
  if (tiret < 1 || !Object.hasOwn(IMAGES_POKEMONTCG, extension)) return undefined;
  const [autre, numeros] = IMAGES_POKEMONTCG[extension];
  for (const entree of numeros.split(' ')) {
    const [localId, numero = localId] = entree.split(':');
    if (localId === id.slice(tiret + 1)) return `${POKEMONTCG}/${autre}/${numero}`;
  }
  return undefined;
}

/** Logo ou symbole d'une extension ; `undefined` si TCGdex n'en a pas. */
export function setAssetUrl(
  base: string | undefined,
  format: TcgdexImageFormat = 'webp',
): string | undefined {
  const clean = cleanBase(base);
  return clean ? `${clean}.${format}` : undefined;
}

function cleanBase(base: string | undefined): string | undefined {
  const trimmed = base?.trim().replace(/\/+$/, '');
  return trimmed || undefined;
}
