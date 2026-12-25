import { Injectable, inject, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';

/**
 * Nouvelles versions de l'app (ADR 0037) : quand le service worker en a téléchargé une,
 * `versionPrete` passe à vrai et une modale prévient l'utilisateur avant de recharger. Sans
 * rechargement, le service worker continuerait de servir l'ancienne version.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private readonly updates = inject(SwUpdate);

  /** Une nouvelle version est prête : il reste à recharger l'app. */
  readonly versionPrete = signal(false);

  start(): void {
    if (!this.updates.isEnabled) return;
    this.updates.versionUpdates.subscribe((event) => {
      if (event.type === 'VERSION_READY') this.versionPrete.set(true);
    });
    // Vérifie aussi au retour sur l'app (tablette sortie de veille, onglet réaffiché).
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && !this.versionPrete()) this.check();
    });
    this.check();
  }

  /** Recharge l'app sur la nouvelle version. */
  appliquer(): void {
    document.location.reload();
  }

  private check(): void {
    this.updates.checkForUpdate().catch(() => undefined);
  }
}
