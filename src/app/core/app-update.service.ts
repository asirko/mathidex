import { Injectable, inject } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';

/**
 * Applique tout de suite les nouvelles versions de l'app : sans ça, le service worker
 * continue de servir l'ancienne version jusqu'au chargement suivant.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private readonly updates = inject(SwUpdate);

  start(): void {
    if (!this.updates.isEnabled) return;
    this.updates.versionUpdates.subscribe((event) => {
      if (event.type === 'VERSION_READY') document.location.reload();
    });
    // Vérifie aussi au retour sur l'app (tablette sortie de veille, onglet réaffiché).
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.check();
    });
    this.check();
  }

  private check(): void {
    this.updates.checkForUpdate().catch(() => undefined);
  }
}
