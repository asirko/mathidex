import { TestBed } from '@angular/core/testing';
import { IDBFactory } from 'fake-indexeddb';

import { APP_CACHE } from './app-cache';
import { IdbCache } from './idb-cache';

describe('APP_CACHE', () => {
  it('fournit un IdbCache unique par défaut', () => {
    const cache = TestBed.inject(APP_CACHE);
    expect(cache).toBeInstanceOf(IdbCache);
    expect(TestBed.inject(APP_CACHE)).toBe(cache);
  });

  it('se remplace dans les tests', async () => {
    const fake = new IdbCache({ factory: new IDBFactory() });
    TestBed.configureTestingModule({ providers: [{ provide: APP_CACHE, useValue: fake }] });
    const cache = TestBed.inject(APP_CACHE);
    await cache.set('k', 'v', 1000);
    expect(await cache.get('k')).toBe('v');
  });
});
