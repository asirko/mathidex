import { Injectable, InjectionToken, inject } from '@angular/core';
import {
  FieldPath,
  Firestore,
  collection,
  getDocsFromServer,
  query,
  where,
} from '@angular/fire/firestore';

import {
  CollectionPartagee,
  ROLES,
  trierCollections,
  versCollectionPartagee,
} from './collections.models';

/** Document brut renvoyé par Firestore. */
export interface DocumentBrut {
  id: string;
  donnees: unknown;
}

/** Accès minimal à Firestore, remplaçable dans les tests. */
export interface CollectionsFirestore {
  /**
   * Requête « mes collections » : `collections` où `members.<uid>` vaut un rôle valide.
   * C'est la seule forme de liste acceptée par les règles (firestore.rules) ; elle n'a
   * pas besoin d'index composite (index automatique du champ `members.<uid>`).
   * Lue sur le serveur, pas dans le cache : un refus des règles ou une absence de réseau
   * remonte en erreur (`permission-denied`, `unavailable`).
   */
  lireMesCollections(uid: string): Promise<DocumentBrut[]>;
}

export const COLLECTIONS_FIRESTORE = new InjectionToken<CollectionsFirestore>(
  'COLLECTIONS_FIRESTORE',
  {
    providedIn: 'root',
    factory: () => {
      const firestore = inject(Firestore);
      return {
        lireMesCollections: async (uid) => {
          const requete = query(
            collection(firestore, 'collections'),
            // FieldPath : l'uid est un segment, jamais interprété (points, etc.).
            where(new FieldPath('members', uid), 'in', [...ROLES]),
          );
          const snap = await getDocsFromServer(requete);
          return snap.docs.map((d) => ({ id: d.id, donnees: d.data() }));
        },
      };
    },
  },
);

/** Collections partagées dont l'utilisateur est membre (ADR 0017). */
@Injectable({ providedIn: 'root' })
export class CollectionsService {
  private readonly firestore = inject(COLLECTIONS_FIRESTORE);

  /** Collections de `uid`, triées par nom, avec son rôle dans chacune. */
  async mesCollections(uid: string): Promise<CollectionPartagee[]> {
    const documents = await this.firestore.lireMesCollections(uid);
    return trierCollections(
      documents
        .map((d) => versCollectionPartagee(d.id, d.donnees, uid))
        .filter((c): c is CollectionPartagee => c !== null),
    );
  }
}
