import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';

import { AuthService } from './auth.service';
import { FirebaseService } from './firebase/firebase.service';

/** Accès minimal à Firestore pour `admins/{uid}`, remplaçable dans les tests. */
export interface AdminFirestore {
  /** Vrai si `admins/{uid}` existe ; lu sur le serveur (les règles n'autorisent que soi). */
  existe(uid: string): Promise<boolean>;
}

export const ADMIN_FIRESTORE = new InjectionToken<AdminFirestore>('ADMIN_FIRESTORE', {
  providedIn: 'root',
  // Firestore chargé à la demande (ADR 0026) : l'adaptateur vit dans `admin.firebase.ts`.
  factory: () => {
    const api = inject(FirebaseService).adaptateur(() =>
      import('./admin.firebase').then((m) => m.adminFirestore),
    );
    return { existe: async (uid) => (await api()).existe(uid) };
  },
});

/**
 * Super-admin (E4-10, ADR 0024) : l'utilisateur connecté a un document `admins/{uid}`.
 * Lu une fois par utilisateur ; une erreur (hors ligne…) vaut « non » et sera retentée au
 * prochain appel. Ce n'est qu'un affichage : les règles Firestore font la sécurité.
 */
@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly auth = inject(AuthService);
  private readonly firestore = inject(ADMIN_FIRESTORE);

  /** uid vérifié et sa réponse. */
  private readonly reponse = signal<{ uid: string; admin: boolean } | null>(null);
  private enCours: { uid: string; promesse: Promise<boolean> } | null = null;

  /** Vrai si l'utilisateur connecté est super-admin (après `verifier()`). */
  readonly estAdmin = computed(() => {
    const uid = this.uidConnecte();
    const reponse = this.reponse();
    return uid !== null && reponse?.uid === uid && reponse.admin;
  });

  /** Vérifie (une fois par utilisateur) que l'utilisateur connecté est super-admin. */
  verifier(): Promise<boolean> {
    const uid = this.uidConnecte();
    if (uid === null) return Promise.resolve(false);
    const reponse = this.reponse();
    if (reponse?.uid === uid) return Promise.resolve(reponse.admin);
    if (this.enCours?.uid === uid) return this.enCours.promesse;

    const promesse = this.firestore.existe(uid).then(
      (admin) => {
        this.reponse.set({ uid, admin });
        return admin;
      },
      () => false,
    );
    const courant = { uid, promesse };
    this.enCours = courant;
    void promesse.finally(() => {
      if (this.enCours === courant) this.enCours = null;
    });
    return promesse;
  }

  private uidConnecte(): string | null {
    return this.auth.connecte() ? (this.auth.utilisateur()?.uid ?? null) : null;
  }
}
