import { inject } from '@angular/core';
import {
  FieldPath,
  Firestore,
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocsFromServer,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from '@angular/fire/firestore';

import type { InvitationsFirestore } from './invitation.service';
import { estRefusDesRegles } from './invitations.models';

/** Adaptateur Firestore des invitations, importé à la demande (ADR 0026). */
export function invitationsFirestore(): InvitationsFirestore {
  const firestore = inject(Firestore);
  const invitations = collection(firestore, 'invitations');
  return {
    creer: (jeton, donnees) =>
      setDoc(doc(invitations, jeton), { ...donnees, createdAt: serverTimestamp() }),
    lire: async (jeton) => {
      const snap = await getDocFromServer(doc(invitations, jeton));
      return snap.exists() ? snap.data() : null;
    },
    listerCreeesPar: async (uid) => {
      const snap = await getDocsFromServer(query(invitations, where('createdBy', '==', uid)));
      return snap.docs.map((d) => ({ id: d.id, donnees: d.data() }));
    },
    accepter: (plan) => {
      const lot = writeBatch(firestore);
      lot.update(doc(invitations, plan.jeton), {
        usedBy: plan.uid,
        usedAt: serverTimestamp(),
      });
      lot.set(doc(firestore, 'allowedUsers', plan.cleEmail), { invitation: plan.jeton });
      const ecriture = plan.collection;
      const ref = doc(firestore, 'collections', ecriture.id);
      if (ecriture.action === 'creer') {
        lot.set(ref, ecriture.donnees);
      } else {
        // FieldPath : l'uid est un segment, jamais interprété (points, etc.).
        lot.update(
          ref,
          new FieldPath('members', ecriture.uid),
          ecriture.role,
          new FieldPath('memberNames', ecriture.uid),
          ecriture.nom,
          'lastInvitation',
          ecriture.jeton,
        );
      }
      return lot.commit();
    },
    supprimer: (jeton) => deleteDoc(doc(invitations, jeton)),
    estMembre: async (collectionId, uid) => {
      try {
        const snap = await getDocFromServer(doc(firestore, 'collections', collectionId));
        const membres = snap.get('members') as Record<string, unknown> | undefined;
        return snap.exists() && typeof membres?.[uid] === 'string';
      } catch (erreur) {
        if (estRefusDesRegles(erreur)) return false;
        throw erreur;
      }
    },
  };
}
