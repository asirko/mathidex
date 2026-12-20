/**
 * Entrée du cache : la valeur et ses dates (millisecondes depuis l'epoch).
 * Fonctions pures, sans IndexedDB : l'horloge est passée en paramètre.
 */
export interface CacheEntry<T> {
  value: T;
  storedAt: number;
  /** `Infinity` : n'expire jamais. */
  expiresAt: number;
}

/** `fresh` : utilisable ; `stale` : expirée (secours si la source échoue) ; `missing` : absente. */
export type CacheState = 'fresh' | 'stale' | 'missing';

export function createEntry<T>(value: T, ttlMs: number, now: number): CacheEntry<T> {
  if (!(ttlMs > 0)) {
    throw new RangeError(`TTL invalide : ${ttlMs} (attendu : nombre de millisecondes > 0)`);
  }
  return { value, storedAt: now, expiresAt: now + ttlMs };
}

export function cacheState(entry: CacheEntry<unknown> | undefined, now: number): CacheState {
  if (!entry) {
    return 'missing';
  }
  // Horloge revenue en arrière (réglage manuel de la tablette) : on ne fait plus confiance.
  if (now < entry.storedAt) {
    return 'stale';
  }
  return now < entry.expiresAt ? 'fresh' : 'stale';
}

/** Vérifie la forme d'une valeur relue d'IndexedDB (ancienne version, corruption). */
export function isCacheEntry(value: unknown): value is CacheEntry<unknown> {
  if (typeof value !== 'object' || value === null || !('value' in value)) {
    return false;
  }
  const { storedAt, expiresAt } = value as Partial<CacheEntry<unknown>>;
  return typeof storedAt === 'number' && typeof expiresAt === 'number';
}
