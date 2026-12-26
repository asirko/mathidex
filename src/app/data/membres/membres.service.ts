import { Injectable, InjectionToken, inject } from '@angular/core';

import { FirebaseService } from '../../core/firebase/firebase.service';
import { RoleInvite } from '../invitations/invitations.models';
import { Membre, versMembres } from './membres.models';

/** Accès minimal à Firestore pour les membres, remplaçable dans les tests. */
export interface MembresFirestore {
  /** Données de `collections/{id}`, lues sur le serveur ; `null` si absent. */
  lireCollection(collectionId: string): Promise<unknown>;
  /** Supprime `members.<uid>` et `memberNames.<uid>` en une seule écriture. */
  retirer(collectionId: string, uid: string): Promise<void>;
  /** Écrit `members.<uid> = role` (ADR 0039). */
  changerRole(collectionId: string, uid: string, role: RoleInvite): Promise<void>;
  /** `members.<a> = "owner"` et `members.<moi> = "editor"` en une écriture (ADR 0043). */
  transferer(collectionId: string, moi: string, a: string): Promise<void>;
}

export const MEMBRES_FIRESTORE = new InjectionToken<MembresFirestore>('MEMBRES_FIRESTORE', {
  providedIn: 'root',
  // Firestore chargé à la demande (ADR 0026) : l'adaptateur vit dans `membres.firebase.ts`.
  factory: () => {
    const api = inject(FirebaseService).adaptateur(() =>
      import('./membres.firebase').then((m) => m.membresFirestore),
    );
    return {
      lireCollection: async (id) => (await api()).lireCollection(id),
      retirer: async (id, uid) => (await api()).retirer(id, uid),
      changerRole: async (id, uid, role) => (await api()).changerRole(id, uid, role),
      transferer: async (id, moi, a) => (await api()).transferer(id, moi, a),
    };
  },
});

/**
 * Membres d'une collection (E4-11, ADR 0024). Les règles Firestore (E4-07) font la
 * sécurité : seul le `owner` retire un membre, jamais lui-même, ou change son rôle entre
 * éditeur et lecteur (ADR 0039), ou donne la collection à un membre (ADR 0043).
 */
@Injectable({ providedIn: 'root' })
export class MembresService {
  private readonly firestore = inject(MEMBRES_FIRESTORE);

  /** Membres de la collection, vus par `uidCourant` ; liste vide si elle n'existe pas. */
  async membres(collectionId: string, uidCourant: string): Promise<Membre[]> {
    return versMembres(await this.firestore.lireCollection(collectionId), uidCourant);
  }

  /** Retire `uid` de la collection (il garde l'accès à l'app, ADR 0024). */
  retirer(collectionId: string, uid: string): Promise<void> {
    return this.firestore.retirer(collectionId, uid);
  }

  /** Passe `uid` en éditeur ou en lecteur, sans le réinviter (ADR 0039). */
  changerRole(collectionId: string, uid: string, role: RoleInvite): Promise<void> {
    return this.firestore.changerRole(collectionId, uid, role);
  }

  /** Donne la collection à `a`, qui devient propriétaire ; `moi` devient éditeur (ADR 0043). */
  transferer(collectionId: string, moi: string, a: string): Promise<void> {
    return this.firestore.transferer(collectionId, moi, a);
  }
}
