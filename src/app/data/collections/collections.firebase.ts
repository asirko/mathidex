import { inject } from '@angular/core';
import {
  FieldPath,
  Firestore,
  collection,
  getDocsFromServer,
  query,
  where,
} from '@angular/fire/firestore';

import { ROLES } from './collections.models';
import type { CollectionsFirestore } from './collections.service';

/** Adaptateur Firestore des collections, importé à la demande (ADR 0026). */
export function collectionsFirestore(): CollectionsFirestore {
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
}
