/**
 * URL des images servies par le CDN de TCGdex (ADR 0007). L'API ne donne qu'une URL de
 * base, à compléter : `{base}/{qualité}.{format}` pour une carte, `{base}.{format}` pour un
 * logo ou un symbole d'extension.
 */

/** `high` : 600 × 825 px (détail) ; `low` : 245 × 337 px (listes, miniatures). */
export type TcgdexImageQuality = 'high' | 'low';
export type TcgdexImageFormat = 'webp' | 'png' | 'jpg';

/** Image d'une carte ; `undefined` si TCGdex n'en a pas. */
export function cardImageUrl(
  base: string | undefined,
  quality: TcgdexImageQuality = 'high',
  format: TcgdexImageFormat = 'webp',
): string | undefined {
  const clean = cleanBase(base);
  return clean ? `${clean}/${quality}.${format}` : undefined;
}

/** Image du CDN TCGdex dans l'édition anglaise, prise faute d'image française (ADR 0054). */
export function estImageAnglaise(url: string | null | undefined): boolean {
  return /^https:\/\/assets\.tcgdex\.net\/en\//.test(url?.trim() ?? '');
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
