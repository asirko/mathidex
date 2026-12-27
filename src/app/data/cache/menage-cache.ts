import { IdbCache } from './idb-cache';

/**
 * Entrées du cache TCGdex gardées après leur expiration (ADR 0049, E) : elles servent de
 * secours hors ligne. Au-delà, elles sont effacées.
 */
export const GARDE_CACHE_MS = 30 * 24 * 3600 * 1000;

/** Délai après le démarrage avant le ménage : il ne pèse pas sur le premier affichage. */
export const DELAI_MENAGE_MS = 30_000;

/** Clé du dernier ménage, sur cet appareil. */
export const CLE_MENAGE = 'mathidex.cacheNettoyeLe';

const JOUR_MS = 24 * 3600 * 1000;

/**
 * Fait le ménage du cache TCGdex s'il n'a pas été fait depuis un jour et que l'appareil est
 * en ligne (hors ligne, une entrée périmée peut être la seule copie). Renvoie le nombre
 * d'entrées effacées, ou `null` si rien n'a été tenté. Ne lève jamais.
 */
export async function menageCache(
  cache: Pick<IdbCache, 'purgeExpired'>,
  maintenant = Date.now(),
  enLigne = navigator.onLine,
): Promise<number | null> {
  if (!enLigne) return null;
  try {
    const dernier = Number(localStorage.getItem(CLE_MENAGE));
    if (dernier > 0 && dernier <= maintenant && maintenant - dernier < JOUR_MS) return null;
    const effacees = await cache.purgeExpired(GARDE_CACHE_MS);
    localStorage.setItem(CLE_MENAGE, String(maintenant));
    return effacees;
  } catch {
    return null;
  }
}
