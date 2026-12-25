import { inject } from '@angular/core';
import {
  Firestore,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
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
    // Deux égalités : les index automatiques suffisent, pas d'index composé (ADR 0036).
    chercher: async (collectionId, tcgdexId, variant) => {
      const snap = await getDocs(
        query(
          cartes(collectionId),
          where('tcgdexId', '==', tcgdexId),
          where('variant', '==', variant),
        ),
      );
      return snap.docs.map((d) => ({ id: d.id, donnees: d.data() }));
    },
    // Id aléatoire (ADR 0036) : `doc()` sans chemin le tire.
    creer: async (collectionId, donnees) => {
      const ref = doc(cartes(collectionId));
      await setDoc(ref, donnees);
      return ref.id;
    },
    incrementer: (collectionId, carteId, n) =>
      updateDoc(doc(cartes(collectionId), carteId), { quantity: increment(n) }),
    majTcgdex: (collectionId, carteId, champs) =>
      updateDoc(doc(cartes(collectionId), carteId), { ...champs }),
    modifier: (collectionId, carteId, { quantity, condition, verifiedPrice }) =>
      updateDoc(doc(cartes(collectionId), carteId), {
        ...(quantity !== undefined && { quantity }),
        ...(condition !== undefined && { condition: condition ?? deleteField() }),
        ...(verifiedPrice !== undefined && { verifiedPrice: verifiedPrice ?? deleteField() }),
      }),
    // Le prix vérifié valait pour l'ancienne version : il est retiré.
    changerVersion: (collectionId, carteId, { variant, estimatedPrice, priceHistory }) =>
      updateDoc(doc(cartes(collectionId), carteId), {
        variant,
        estimatedPrice,
        priceHistory,
        verifiedPrice: deleteField(),
      }),
    supprimer: (collectionId, carteId) => deleteDoc(doc(cartes(collectionId), carteId)),
  };
}
