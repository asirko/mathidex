import { inject } from '@angular/core';
import {
  FieldPath,
  Firestore,
  deleteField,
  doc,
  getDocFromServer,
  updateDoc,
} from '@angular/fire/firestore';

import type { MembresFirestore } from './membres.service';

/** Adaptateur Firestore des membres, importé à la demande (ADR 0026). */
export function membresFirestore(): MembresFirestore {
  const firestore = inject(Firestore);
  return {
    lireCollection: async (collectionId) => {
      const snap = await getDocFromServer(doc(firestore, 'collections', collectionId));
      return snap.exists() ? snap.data() : null;
    },
    // FieldPath : l'uid est un segment, jamais interprété (points, etc.).
    retirer: (collectionId, uid) =>
      updateDoc(
        doc(firestore, 'collections', collectionId),
        new FieldPath('members', uid),
        deleteField(),
        new FieldPath('memberNames', uid),
        deleteField(),
      ),
    changerRole: (collectionId, uid, role) =>
      updateDoc(doc(firestore, 'collections', collectionId), new FieldPath('members', uid), role),
    transferer: (collectionId, moi, a) =>
      updateDoc(
        doc(firestore, 'collections', collectionId),
        new FieldPath('members', a),
        'owner',
        new FieldPath('members', moi),
        'editor',
      ),
  };
}
