import { CacheEntry, cacheState, createEntry, isCacheEntry } from './cache-entry';

export const CACHE_DB_NAME = 'mathidex-cache';
export const CACHE_STORE = 'entries';
const DB_VERSION = 1;

export interface IdbCacheOptions {
  /** `undefined` si IndexedDB est indisponible : le cache ne garde alors rien. */
  factory: IDBFactory | undefined;
  now?: () => number;
  dbName?: string;
}

/**
 * Cache clé / valeur persistant dans IndexedDB, avec une durée de vie par entrée.
 * Ne lève jamais d'erreur liée au stockage : au pire, il se comporte comme un cache vide.
 */
export class IdbCache {
  private readonly factory: IDBFactory | undefined;
  private readonly now: () => number;
  private readonly dbName: string;
  private db?: Promise<IDBDatabase | undefined>;

  constructor(options: IdbCacheOptions) {
    this.factory = options.factory;
    this.now = options.now ?? Date.now;
    this.dbName = options.dbName ?? CACHE_DB_NAME;
  }

  /** Valeur encore valable, sinon `undefined`. */
  async get<T>(key: string): Promise<T | undefined> {
    const entry = await this.readEntry<T>(key);
    return cacheState(entry, this.now()) === 'fresh' ? entry?.value : undefined;
  }

  async set<T>(key: string, value: T, ttlMs: number): Promise<void> {
    const entry = createEntry(value, ttlMs, this.now());
    await this.run('readwrite', (store) => store.put(entry, key));
  }

  async delete(key: string): Promise<void> {
    await this.run('readwrite', (store) => store.delete(key));
  }

  async clear(): Promise<void> {
    await this.run('readwrite', (store) => store.clear());
  }

  /**
   * Valeur valable du cache, sinon appel de `fetcher` et mise en cache du résultat.
   * Si `fetcher` échoue, sert la valeur expirée quand il y en a une (TCGdex hors ligne).
   */
  async getOrFetch<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): Promise<T> {
    const entry = await this.readEntry<T>(key);
    const state = cacheState(entry, this.now());
    if (entry && state === 'fresh') {
      return entry.value;
    }
    try {
      const value = await fetcher();
      await this.set(key, value, ttlMs);
      return value;
    } catch (error) {
      if (entry) {
        return entry.value;
      }
      throw error;
    }
  }

  /**
   * Supprime les entrées expirées (et illisibles) ; renvoie leur nombre. Avec `garde`, seules
   * celles expirées depuis au moins `garde` ms : une entrée périmée depuis peu sert encore de
   * secours hors ligne (`getOrFetch`).
   */
  async purgeExpired(garde = 0): Promise<number> {
    const now = this.now();
    let removed = 0;
    await this.run('readwrite', (store) => {
      const request = store.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          return;
        }
        const value: unknown = cursor.value;
        const perimee = (entree: CacheEntry<unknown>) =>
          garde > 0 ? now - entree.expiresAt >= garde : cacheState(entree, now) !== 'fresh';
        if (!isCacheEntry(value) || perimee(value)) {
          cursor.delete();
          removed++;
        }
        cursor.continue();
      };
      return request;
    });
    return removed;
  }

  private async readEntry<T>(key: string): Promise<CacheEntry<T> | undefined> {
    const raw = await this.run<unknown>('readonly', (store) => store.get(key));
    return isCacheEntry(raw) ? (raw as CacheEntry<T>) : undefined;
  }

  /** Exécute une requête dans une transaction ; `undefined` si la base est indisponible. */
  private async run<R>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest,
  ): Promise<R | undefined> {
    const db = await this.open();
    if (!db) {
      return undefined;
    }
    try {
      return await new Promise<R>((resolve, reject) => {
        const transaction = db.transaction(CACHE_STORE, mode);
        const request = action(transaction.objectStore(CACHE_STORE));
        transaction.oncomplete = () => resolve(request.result as R);
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
    } catch (error) {
      console.warn('Cache IndexedDB : opération ignorée', error);
      return undefined;
    }
  }

  private open(): Promise<IDBDatabase | undefined> {
    this.db ??= new Promise<IDBDatabase | undefined>((resolve) => {
      if (!this.factory) {
        resolve(undefined);
        return;
      }
      try {
        const request = this.factory.open(this.dbName, DB_VERSION);
        request.onupgradeneeded = () => request.result.createObjectStore(CACHE_STORE);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => {
          console.warn('Cache IndexedDB indisponible', request.error);
          resolve(undefined);
        };
      } catch (error) {
        console.warn('Cache IndexedDB indisponible', error);
        resolve(undefined);
      }
    });
    return this.db;
  }
}
