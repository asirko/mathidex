import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AdminService } from './admin.service';
import { URL_ACCUEIL } from './auth.guards';
import { AuthService } from './auth.service';

/** Page d'administration, hors coquille (E4-10). */
export const URL_ADMIN = '/admin';

/**
 * Réservé au super-admin (`admins/{uid}`, ADR 0024). À placer après `connecteGuard` ; un
 * utilisateur qui n'est pas super-admin repart à l'accueil. Les règles Firestore refusent
 * de toute façon ses écritures : la garde évite seulement une page inutile.
 */
export const adminGuard: CanActivateFn = async () => {
  // inject() avant tout await : le contexte d'injection ne survit pas à l'attente.
  const admin = inject(AdminService);
  const router = inject(Router);
  await inject(AuthService).attendrePret();
  return (await admin.verifier()) ? true : router.parseUrl(URL_ACCUEIL);
};
