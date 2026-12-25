import { Injectable, InjectionToken, inject } from '@angular/core';
import { FirebaseService } from '../../core/firebase/firebase.service';
import {
  CollectionPartagee,
  trierCollections,
  versCollectionPartagee,
} from './collections.models';

/** Document brut renvoyé par Firestore. */
export interface DocumentBrut {
  id: string;
  donnees: unknown;
}

/** Accès minimal à Firestore, remplaçable dans les tests. */
export interface CollectionsFirestore {
  /**
   * Requête « mes collections » : `collections` où `members.<uid>` vaut un rôle valide.
   * C'est la seule forme de liste acceptée par les règles (firestore.rules) ; elle n'a
   * pas besoin d'index composite (index automatique du champ `members.<uid>`).
   * Lue sur le serveur, pas dans le cache : un refus des règles ou une absence de réseau
   * remonte en erreur (`permission-denied`, `unavailable`).
   */
  lireMesCollections(uid: string): Promise<DocumentBrut[]>;
}

export const COLLECTIONS_FIRESTORE = new InjectionToken<CollectionsFirestore>(
  'COLLECTIONS_FIRESTORE',
  {
    providedIn: 'root',
    // Firestore chargé à la demande (ADR 0026) : l'adaptateur vit dans `collections.firebase.ts`.
    factory: () => {
      const api = inject(FirebaseService).adaptateur(() =>
        import('./collections.firebase').then((m) => m.collectionsFirestore),
      );
      return {
        lireMesCollections: async (uid) => (await api()).lireMesCollections(uid),
      };
    },
  },
);

/** Collections partagées dont l'utilisateur est membre (ADR 0017). */
@Injectable({ providedIn: 'root' })
export class CollectionsService {
  private readonly firestore = inject(COLLECTIONS_FIRESTORE);
  /** Lectures en cours, par utilisateur. */
  private readonly enCours = new Map<string, Promise<CollectionPartagee[]>>();

  /**
   * Collections de `uid`, triées par nom, avec son rôle dans chacune. Une lecture déjà en
   * cours pour `uid` est partagée : au démarrage, le contrôle d'accès et la collection
   * active n'en font qu'une (ADR 0038).
   */
  mesCollections(uid: string): Promise<CollectionPartagee[]> {
    let lecture = this.enCours.get(uid);
    if (!lecture) {
      lecture = this.lire(uid).finally(() => this.enCours.delete(uid));
      this.enCours.set(uid, lecture);
    }
    return lecture;
  }

  private async lire(uid: string): Promise<CollectionPartagee[]> {
    const documents = await this.firestore.lireMesCollections(uid);
    return trierCollections(
      documents
        .map((d) => versCollectionPartagee(d.id, d.donnees, uid))
        .filter((c): c is CollectionPartagee => c !== null),
    );
  }
}
