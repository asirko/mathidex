import { inject } from '@angular/core';
import {
  Firestore,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from '@angular/fire/firestore';

import { versDate } from './collection-card.models';
import type { CartesFirestore } from './collection-repository';

/**
 * Horodatage serveur posé à chaque création ou modification d'une ligne : la
 * synchronisation par différence ne relira que les lignes changées (ADR 0049, A.1). Les
 * règles Firestore le refusent s'il n'est pas `request.time`.
 */
const horodate = () => ({ updatedAt: serverTimestamp() });

/** Adaptateur Firestore de `collections/{id}/cards`, importé à la demande (ADR 0026). */
export function cartesFirestore(): CartesFirestore {
  const firestore = inject(Firestore);
  const cartes = (collectionId: string) =>
    collection(firestore, 'collections', collectionId, 'cards');
  return {
    ecouter: (collectionId, suivant, erreur) =>
      onSnapshot(
        query(cartes(collectionId), orderBy('addedAt', 'desc')),
        (snap) =>
          suivant({
            ids: snap.docs.map((d) => d.id),
            changements: snap
              .docChanges()
              .map(({ type, doc: d }) =>
                type === 'removed'
                  ? { type: 'retrait', id: d.id }
                  : { type: type === 'added' ? 'ajout' : 'modif', id: d.id, donnees: d.data() },
              ),
            depuisLeCache: snap.metadata.fromCache,
          }),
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
      await setDoc(ref, { ...donnees, ...horodate() });
      return ref.id;
    },
    incrementer: (collectionId, carteId, n) =>
      updateDoc(doc(cartes(collectionId), carteId), { quantity: increment(n), ...horodate() }),
    majTcgdex: (collectionId, majs) => {
      const lot = writeBatch(firestore);
      for (const { carteId, champs } of majs)
        lot.update(doc(cartes(collectionId), carteId), { ...champs, ...horodate() });
      return lot.commit();
    },
    lirePrixRelusLe: async (collectionId) => {
      const snap = await getDoc(doc(firestore, 'collections', collectionId));
      return versDate(snap.get('prixRelusLe'));
    },
    noterPrixRelus: (collectionId, date) =>
      updateDoc(doc(firestore, 'collections', collectionId), { prixRelusLe: date }),
    modifier: (collectionId, carteId, { quantity, condition, verifiedPrice }) =>
      updateDoc(doc(cartes(collectionId), carteId), {
        ...(quantity !== undefined && { quantity }),
        ...(condition !== undefined && { condition: condition ?? deleteField() }),
        ...(verifiedPrice !== undefined && { verifiedPrice: verifiedPrice ?? deleteField() }),
        ...horodate(),
      }),
    // Le prix vérifié valait pour l'ancienne version : il est retiré.
    changerVersion: (collectionId, carteId, { variant, estimatedPrice, priceHistory }) =>
      updateDoc(doc(cartes(collectionId), carteId), {
        variant,
        estimatedPrice,
        priceHistory,
        verifiedPrice: deleteField(),
        ...horodate(),
      }),
    // Suppression logique (ADR 0049, A.2) : le document reste, marqué.
    supprimer: (collectionId, carteId) =>
      updateDoc(doc(cartes(collectionId), carteId), {
        deletedAt: serverTimestamp(),
        ...horodate(),
      }),
    // Une seule inégalité : l'index automatique suffit.
    supprimeesAvant: async (collectionId, avant) => {
      const snap = await getDocs(query(cartes(collectionId), where('deletedAt', '<', avant)));
      return snap.docs.map((d) => d.id);
    },
    effacer: (collectionId, carteIds) => {
      const lot = writeBatch(firestore);
      for (const id of carteIds) lot.delete(doc(cartes(collectionId), id));
      return lot.commit();
    },
  };
}
