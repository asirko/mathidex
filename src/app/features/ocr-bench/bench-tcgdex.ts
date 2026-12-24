/** Lectures TCGdex et images du banc d'essai (hors application : appels directs à l'API). */

import { Expected } from './bench-scoring';

export const API = 'https://api.tcgdex.net/v2/fr';

export interface TcgdexCard {
  name: string;
  localId: string;
  image: string;
  set: { id: string; cardCount: { official: number } };
}

export interface SetInfo {
  codes: string[];
  serieId: string | null;
}

export async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} : HTTP ${response.status}`);
  return (await response.json()) as T;
}

/** Codes d'extension (officiel et localisé) et série d'une extension. */
export async function fetchSetInfo(setId: string): Promise<SetInfo> {
  const set = await fetchJson<{
    abbreviation?: { official?: string; localized?: string };
    serie?: { id?: string };
  }>(`${API}/sets/${setId}`);
  return {
    codes: [set.abbreviation?.official, set.abbreviation?.localized].filter(
      (c): c is string => !!c,
    ),
    serieId: set.serie?.id ?? null,
  };
}

/**
 * Valeurs attendues d'une carte ; `codes` choisit, d'après l'extension, les codes à noter.
 * Les extensions sont lues une fois par `sets`.
 */
export async function fetchExpected(
  id: string,
  sets: Map<string, Promise<SetInfo>>,
  codes: (info: SetInfo) => string[],
): Promise<{ expected: Expected; card: TcgdexCard }> {
  const card = await fetchJson<TcgdexCard>(`${API}/cards/${id}`);
  if (!sets.has(card.set.id)) sets.set(card.set.id, fetchSetInfo(card.set.id));
  const info = await (sets.get(card.set.id) as Promise<SetInfo>);
  return {
    card,
    expected: {
      name: card.name,
      localId: card.localId,
      total: card.set.cardCount.official,
      codes: codes(info),
    },
  };
}

export async function blobToCanvas(blob: Blob): Promise<HTMLCanvasElement> {
  // Respecte l'orientation EXIF des photos.
  const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas;
}
