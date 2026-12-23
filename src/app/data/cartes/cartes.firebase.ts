import { inject } from '@angular/core';
import {
  Firestore,
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from '@angular/fire/firestore';

import type { CartesFirestore } from './collection-repository';

/** Adaptateur Firestore de `collections/{id}/cards`, importé à la demande (ADR 0026). */
export function cartesFirestore(): CartesFirestore {
  const firestore = inject(Firestore);
  const cartes = (collectionId: string) =>
    collection(firestore, 'collections', collectionId, 'cards');
  return {
    ecouter: (collectionId, suivant, erreur) =>
      onSnapshot(
        query(cartes(collectionId), orderBy('addedAt', 'desc')),
        (snap) => suivant(snap.docs.map((d) => ({ id: d.id, donnees: d.data() }))),
        erreur,
      ),
    lire: async (collectionId, carteId) => {
      const snap = await getDoc(doc(cartes(collectionId), carteId));
      return snap.exists() ? snap.data() : null;
    },
    creer: (collectionId, carteId, donnees) =>
      setDoc(doc(cartes(collectionId), carteId), donnees),
    incrementer: (collectionId, carteId, n) =>
      updateDoc(doc(cartes(collectionId), carteId), { quantity: increment(n) }),
    majPrix: (collectionId, carteId, { estimatedPrice, priceHistory }) =>
      updateDoc(doc(cartes(collectionId), carteId), { estimatedPrice, priceHistory }),
    supprimer: (collectionId, carteId) => deleteDoc(doc(cartes(collectionId), carteId)),
  };
}
