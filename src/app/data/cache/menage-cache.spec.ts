import { CLE_MENAGE, GARDE_CACHE_MS, menageCache } from './menage-cache';

const MAINTENANT = new Date(2026, 11, 27, 9).getTime();
const HEURE = 3600 * 1000;

describe('ménage du cache TCGdex', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it(`efface les entrées périmées depuis ${GARDE_CACHE_MS / (24 * HEURE)} jours, une fois par jour`, async () => {
    const cache = { purgeExpired: vi.fn(async () => 3) };
    await expect(menageCache(cache, MAINTENANT, true)).resolves.toBe(3);
    expect(cache.purgeExpired).toHaveBeenCalledWith(GARDE_CACHE_MS);

    await expect(menageCache(cache, MAINTENANT + 23 * HEURE, true)).resolves.toBeNull();
    await expect(menageCache(cache, MAINTENANT + 25 * HEURE, true)).resolves.toBe(3);
    expect(cache.purgeExpired).toHaveBeenCalledTimes(2);
  });

  it('ne touche à rien hors ligne : une entrée périmée peut être la seule copie', async () => {
    const cache = { purgeExpired: vi.fn(async () => 1) };
    await expect(menageCache(cache, MAINTENANT, false)).resolves.toBeNull();
    expect(cache.purgeExpired).not.toHaveBeenCalled();
  });

  it('recommence si l’horloge est revenue en arrière, et ne lève jamais', async () => {
    localStorage.setItem(CLE_MENAGE, String(MAINTENANT + 48 * HEURE));
    const cache = {
      purgeExpired: vi.fn(async (): Promise<number> => Promise.reject(new Error('IDB'))),
    };
    await expect(menageCache(cache, MAINTENANT, true)).resolves.toBeNull();
    expect(cache.purgeExpired).toHaveBeenCalledOnce();
    expect(localStorage.getItem(CLE_MENAGE)).toBe(String(MAINTENANT + 48 * HEURE));
  });
});
