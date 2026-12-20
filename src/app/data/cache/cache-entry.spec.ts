import { CacheEntry, cacheState, createEntry, isCacheEntry } from './cache-entry';

const HOUR = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 20, 12);

describe('createEntry', () => {
  it("date l'entrée et calcule son expiration à partir du TTL", () => {
    expect(createEntry({ a: 1 }, HOUR, NOW)).toEqual({
      value: { a: 1 },
      storedAt: NOW,
      expiresAt: NOW + HOUR,
    });
  });

  it("accepte un TTL infini : l'entrée n'expire jamais", () => {
    expect(createEntry('x', Infinity, NOW).expiresAt).toBe(Infinity);
  });

  it.each([0, -1, NaN])('refuse un TTL invalide (%s)', (ttl) => {
    expect(() => createEntry('x', ttl, NOW)).toThrow(RangeError);
  });
});

describe('cacheState', () => {
  const entry: CacheEntry<string> = createEntry('x', HOUR, NOW);

  it('« missing » sans entrée', () => {
    expect(cacheState(undefined, NOW)).toBe('missing');
  });

  it('« fresh » avant expiration', () => {
    expect(cacheState(entry, NOW)).toBe('fresh');
    expect(cacheState(entry, NOW + HOUR - 1)).toBe('fresh');
  });

  it('« stale » à partir de la date d’expiration', () => {
    expect(cacheState(entry, NOW + HOUR)).toBe('stale');
    expect(cacheState(entry, NOW + 10 * HOUR)).toBe('stale');
  });

  it("« stale » si l'horloge a reculé avant la date d'écriture", () => {
    expect(cacheState(entry, NOW - 1)).toBe('stale');
  });
});

describe('isCacheEntry', () => {
  it('reconnaît une entrée bien formée', () => {
    expect(isCacheEntry(createEntry(null, HOUR, NOW))).toBe(true);
  });

  it.each([
    undefined,
    null,
    'x',
    {},
    { value: 1, storedAt: NOW },
    { value: 1, storedAt: 'hier', expiresAt: NOW },
  ])('rejette une valeur corrompue (%j)', (value) => {
    expect(isCacheEntry(value)).toBe(false);
  });
});
