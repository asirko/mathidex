import { inject } from '@angular/core';
import { Auth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from '@angular/fire/auth';

import type { AuthFirebase } from './auth.service';

/** Adaptateur Firebase Auth, importé à la demande (ADR 0026). */
export function authFirebase(): AuthFirebase {
  const auth = inject(Auth);
  return {
    surChangement: (cb) => onAuthStateChanged(auth, cb),
    connexionGoogle: async () => {
      const fournisseur = new GoogleAuthProvider();
      // Toujours proposer le choix du compte : la tablette peut être partagée.
      fournisseur.setCustomParameters({ prompt: 'select_account' });
      return (await signInWithPopup(auth, fournisseur)).user;
    },
    deconnexion: () => signOut(auth),
  };
}
