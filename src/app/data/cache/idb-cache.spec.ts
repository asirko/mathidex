import { IDBFactory } from 'fake-indexeddb';

import { CACHE_DB_NAME, CACHE_STORE, IdbCache } from './idb-cache';

const HOUR = 60 * 60 * 1000;
const START = Date.UTC(2026, 11, 20, 12);

describe('IdbCache', () => {
  let now: number;
  let cache: IdbCache;

  beforeEach(() => {
    now = START;
    cache = new IdbCache({ factory: new IDBFactory(), now: () => now });
  });

  it('relit une valeur écrite', async () => {
    await cache.set('sets', [{ id: 'sv01' }], HOUR);
    expect(await cache.get('sets')).toEqual([{ id: 'sv01' }]);
  });

  it('renvoie undefined pour une clé inconnue', async () => {
    expect(await cache.get('inconnue')).toBeUndefined();
  });

  it('ne renvoie plus une valeur expirée', async () => {
    await cache.set('sets', 'x', HOUR);
    now += HOUR;
    expect(await cache.get('sets')).toBeUndefined();
  });

  it('conserve les données entre deux ouvertures de la base', async () => {
    const factory = new IDBFactory();
    await new IdbCache({ factory, now: () => now }).set('k', 42, HOUR);
    expect(await new IdbCache({ factory, now: () => now }).get('k')).toBe(42);
  });

  it('supprime une clé, puis vide tout', async () => {
    await cache.set('a', 1, HOUR);
    await cache.set('b', 2, HOUR);
    await cache.delete('a');
    expect(await cache.get('a')).toBeUndefined();
    expect(await cache.get('b')).toBe(2);
    await cache.clear();
    expect(await cache.get('b')).toBeUndefined();
  });

  it('purge les entrées expirées et garde les autres', async () => {
    await cache.set('court', 1, HOUR);
    await cache.set('long', 2, 3 * HOUR);
    now += 2 * HOUR;
    expect(await cache.purgeExpired()).toBe(1);
    now = START;
    expect(await cache.get('court')).toBeUndefined();
    expect(await cache.get('long')).toBe(2);
  });

  it('avec une garde, ne purge que les entrées expirées depuis assez longtemps', async () => {
    await cache.set('vieille', 1, HOUR);
    await cache.set('recente', 2, 3 * HOUR);
    now += 5 * HOUR;
    expect(await cache.purgeExpired(3 * HOUR)).toBe(1);
    now = START;
    expect(await cache.get('vieille')).toBeUndefined();
    expect(await cache.get('recente')).toBe(2);
  });

  describe('getOrFetch', () => {
    it('appelle la source quand la clé manque, puis sert le cache', async () => {
      const fetcher = vi.fn().mockResolvedValue('frais');
      expect(await cache.getOrFetch('k', HOUR, fetcher)).toBe('frais');
      expect(await cache.getOrFetch('k', HOUR, fetcher)).toBe('frais');
      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    it('rafraîchit une entrée expirée', async () => {
      await cache.set('k', 'ancien', HOUR);
      now += HOUR;
      expect(await cache.getOrFetch('k', HOUR, () => Promise.resolve('nouveau'))).toBe('nouveau');
      expect(await cache.get('k')).toBe('nouveau');
    });

    it('sert la valeur expirée si la source échoue (TCGdex hors ligne)', async () => {
      await cache.set('k', 'ancien', HOUR);
      now += HOUR;
      const failing = () => Promise.reject(new Error('réseau'));
      expect(await cache.getOrFetch('k', HOUR, failing)).toBe('ancien');
    });

    it("propage l'erreur de la source quand rien n'est en cache", async () => {
      const failing = () => Promise.reject(new Error('réseau'));
      await expect(cache.getOrFetch('k', HOUR, failing)).rejects.toThrow('réseau');
    });
  });

  describe('sans IndexedDB (navigation privée, navigateur ancien)', () => {
    beforeEach(() => {
      cache = new IdbCache({ factory: undefined, now: () => now });
    });

    it("ne garde rien mais n'échoue pas", async () => {
      await cache.set('k', 1, HOUR);
      expect(await cache.get('k')).toBeUndefined();
      expect(await cache.purgeExpired()).toBe(0);
    });

    it('getOrFetch interroge toujours la source', async () => {
      expect(await cache.getOrFetch('k', HOUR, () => Promise.resolve(7))).toBe(7);
    });
  });

  it('ignore une entrée corrompue', async () => {
    const factory = new IDBFactory();
    const local = new IdbCache({ factory, now: () => now });
    await local.set('k', 1, HOUR);
    await writeRaw(factory, 'k', { pas: 'une entrée' });
    expect(await local.get('k')).toBeUndefined();
    expect(await local.purgeExpired()).toBe(1);
  });
});

/** Écrit directement dans la base, comme une ancienne version de l'app l'aurait fait. */
function writeRaw(factory: IDBFactory, key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const open = factory.open(CACHE_DB_NAME);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction(CACHE_STORE, 'readwrite');
      transaction.objectStore(CACHE_STORE).put(value, key);
      transaction.oncomplete = () => {
        db.close();
        resolve();
      };
      transaction.onerror = () => reject(transaction.error);
    };
  });
}
