import { InjectionToken } from '@angular/core';

import { IdbCache } from './idb-cache';

/**
 * Cache IndexedDB partagé de l'application (données TCGdex : ADR 0007 et 0016).
 * Dans les tests, fournir `new IdbCache({ factory: new IDBFactory() })` de `fake-indexeddb`.
 */
export const APP_CACHE = new InjectionToken<IdbCache>('APP_CACHE', {
  providedIn: 'root',
  factory: () => new IdbCache({ factory: globalThis.indexedDB }),
});
