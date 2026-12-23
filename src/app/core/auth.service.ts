import { DestroyRef, Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import {
  Auth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from '@angular/fire/auth';

/** Accès minimal à Firebase Auth, remplaçable dans les tests. */
export interface AuthFirebase {
  /** Appelle `cb` avec l'état initial puis à chaque changement ; renvoie le désabonnement. */
  surChangement(cb: (utilisateur: User | null) => void): () => void;
  connexionGoogle(): Promise<unknown>;
  deconnexion(): Promise<void>;
}

export const AUTH_FIREBASE = new InjectionToken<AuthFirebase>('AUTH_FIREBASE', {
  providedIn: 'root',
  factory: () => {
    const auth = inject(Auth);
    return {
      surChangement: (cb) => onAuthStateChanged(auth, cb),
      connexionGoogle: () => {
        const fournisseur = new GoogleAuthProvider();
        // Toujours proposer le choix du compte : la tablette peut être partagée.
        fournisseur.setCustomParameters({ prompt: 'select_account' });
        return signInWithPopup(auth, fournisseur);
      },
      deconnexion: () => signOut(auth),
    };
  },
});

/** Codes Firebase d'une connexion abandonnée par l'utilisateur, qui ne sont pas des erreurs. */
const CODES_ANNULATION = new Set([
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/user-cancelled',
]);

/** Vrai si l'erreur vient d'une popup de connexion fermée ou remplacée. */
export function estAnnulationConnexion(erreur: unknown): boolean {
  const code = (erreur as { code?: unknown } | null)?.code;
  return typeof code === 'string' && CODES_ANNULATION.has(code);
}

/**
 * Utilisateur courant et connexion Google (E4-01). La liste blanche et la collection
 * active relèvent des règles Firestore et de E4-06 (ADR 0003, 0017).
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly firebase = inject(AUTH_FIREBASE);
  private readonly _utilisateur = signal<User | null>(null);
  private readonly _pret = signal(false);

  /** Utilisateur connecté, ou `null`. */
  readonly utilisateur = this._utilisateur.asReadonly();
  /** Vrai dès que Firebase a donné l'état initial (session restaurée ou non). */
  readonly pret = this._pret.asReadonly();
  readonly connecte = computed(() => this._utilisateur() !== null);

  private signalerPret: () => void = () => undefined;
  private readonly promessePret = new Promise<void>((resoudre) => (this.signalerPret = resoudre));

  constructor() {
    const desabonner = this.firebase.surChangement((utilisateur) => {
      this._utilisateur.set(utilisateur);
      this._pret.set(true);
      this.signalerPret();
    });
    inject(DestroyRef).onDestroy(desabonner);
  }

  /** Se résout dès que `pret()` est vrai : les gardes de route l'attendent (pas de flash). */
  attendrePret(): Promise<void> {
    return this.promessePret;
  }

  /** Ouvre la connexion Google. Renvoie `false` si l'utilisateur l'a abandonnée. */
  async seConnecter(): Promise<boolean> {
    try {
      await this.firebase.connexionGoogle();
      return true;
    } catch (erreur) {
      if (estAnnulationConnexion(erreur)) return false;
      throw erreur;
    }
  }

  seDeconnecter(): Promise<void> {
    return this.firebase.deconnexion();
  }
}
