import { inject } from '@angular/core';
import {
  FieldPath,
  Firestore,
  collection,
  deleteField,
  doc,
  getDocsFromServer,
  query,
  updateDoc,
  where,
  writeBatch,
} from '@angular/fire/firestore';

import { ROLES } from './collections.models';
import type { CollectionsFirestore } from './collections.service';

/** Adaptateur Firestore des collections, importé à la demande (ADR 0026). */
export function collectionsFirestore(): CollectionsFirestore {
  const firestore = inject(Firestore);
  const refCollection = (id: string) => doc(firestore, 'collections', id);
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
    renommer: (id, nom) => updateDoc(refCollection(id), { name: nom }),
    quitter: (id, uid) =>
      updateDoc(
        refCollection(id),
        new FieldPath('members', uid),
        deleteField(),
        new FieldPath('memberNames', uid),
        deleteField(),
      ),
    lireIdCartes: async (id) => {
      const snap = await getDocsFromServer(collection(refCollection(id), 'cards'));
      return snap.docs.map((d) => d.id);
    },
    lireInvitationsEnAttente: async (id, uid) => {
      // Seule liste permise par les règles : ses propres invitations ; le reste est filtré ici.
      const snap = await getDocsFromServer(
        query(collection(firestore, 'invitations'), where('createdBy', '==', uid)),
      );
      return snap.docs
        .filter((d) => d.get('collectionId') === id && d.get('usedBy') === null)
        .map((d) => d.id);
    },
    supprimerLot: (id, lot) => {
      const ecritures = writeBatch(firestore);
      for (const jeton of lot.invitations) ecritures.delete(doc(firestore, 'invitations', jeton));
      for (const carte of lot.cartes) ecritures.delete(doc(refCollection(id), 'cards', carte));
      if (lot.collection) ecritures.delete(refCollection(id));
      return ecritures.commit();
    },
  };
}
