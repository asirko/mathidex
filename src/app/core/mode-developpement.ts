import { InjectionToken } from '@angular/core';

import { environment } from '../../environments/environment';

/**
 * Vrai quand l'application tourne en développement (`npm start`, `npm run banc`).
 * Jeton plutôt que lecture directe de `environment` : les tests peuvent le changer.
 */
export const MODE_DEVELOPPEMENT = new InjectionToken<boolean>('MODE_DEVELOPPEMENT', {
  providedIn: 'root',
  factory: () => !environment.production,
});
