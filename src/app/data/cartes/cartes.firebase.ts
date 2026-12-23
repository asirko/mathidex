import { inject } from '@angular/core';
import {
  Firestore,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  increment,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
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
    modifier: (collectionId, carteId, { quantity, condition }) =>
      updateDoc(doc(cartes(collectionId), carteId), {
        ...(quantity !== undefined && { quantity }),
        ...(condition !== undefined && { condition: condition ?? deleteField() }),
      }),
    changerVariante: (collectionId, changement) => {
      const lot = writeBatch(firestore);
      const nouvelle = doc(cartes(collectionId), changement.nouvelId);
      if (changement.type === 'deplacement') lot.set(nouvelle, changement.donnees);
      else lot.update(nouvelle, changement.champs);
      lot.delete(doc(cartes(collectionId), changement.ancienId));
      return lot.commit();
    },
    supprimer: (collectionId, carteId) => deleteDoc(doc(cartes(collectionId), carteId)),
  };
}
