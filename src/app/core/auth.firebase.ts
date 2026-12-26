import { inject } from '@angular/core';
import {
  Auth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from '@angular/fire/auth';
import { Firestore, clearIndexedDbPersistence, terminate } from '@angular/fire/firestore';

import { oublierSynchros } from '../data/cartes/synchro-cartes';

import type { AuthFirebase } from './auth.service';

/** Adaptateur Firebase Auth, importé à la demande (ADR 0026). */
export function authFirebase(): AuthFirebase {
  const auth = inject(Auth);
  const firestore = inject(Firestore);
  return {
    surChangement: (cb) => onAuthStateChanged(auth, cb),
    connexionGoogle: async () => {
      const fournisseur = new GoogleAuthProvider();
      // Toujours proposer le choix du compte : la tablette peut être partagée.
      fournisseur.setCustomParameters({ prompt: 'select_account' });
      return (await signInWithPopup(auth, fournisseur)).user;
    },
    connexionJeton: async (jeton) =>
      (await signInWithCredential(auth, GoogleAuthProvider.credential(jeton))).user,
    deconnexion: () => signOut(auth),
    viderCacheLocal: async () => {
      // Firestore doit être arrêté avant d'effacer son cache (ADR 0038) : il n'est plus
      // utilisable ensuite, la page doit être rechargée.
      await terminate(firestore);
      await clearIndexedDbPersistence(firestore);
      // Sans cache, les repères de la synchronisation par différence ne valent plus rien.
      oublierSynchros();
    },
  };
}
