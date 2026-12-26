import { Injectable, InjectionToken, inject } from '@angular/core';
import { FirebaseService } from '../../core/firebase/firebase.service';
import {
  CollectionPartagee,
  LotSuppression,
  nomCollectionValide,
  planSuppression,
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
  /** Change `name` (owner seulement, d'après les règles). */
  renommer(collectionId: string, nom: string): Promise<void>;
  /** Retire `members.<uid>` et `memberNames.<uid>` (editor ou viewer qui part). */
  quitter(collectionId: string, uid: string): Promise<void>;
  /** Id des cartes de la collection, lus sur le serveur. */
  lireIdCartes(collectionId: string): Promise<string[]>;
  /** Jetons des invitations en attente de la collection créées par `uid`, lus sur le serveur. */
  lireInvitationsEnAttente(collectionId: string, uid: string): Promise<string[]>;
  /** Applique un lot de suppression en un seul `writeBatch`. */
  supprimerLot(collectionId: string, lot: LotSuppression): Promise<void>;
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
        renommer: async (id, nom) => (await api()).renommer(id, nom),
        quitter: async (id, uid) => (await api()).quitter(id, uid),
        lireIdCartes: async (id) => (await api()).lireIdCartes(id),
        lireInvitationsEnAttente: async (id, uid) =>
          (await api()).lireInvitationsEnAttente(id, uid),
        supprimerLot: async (id, lot) => (await api()).supprimerLot(id, lot),
      };
    },
  },
);

/** Nom refusé avant d'écrire : vide ou trop long. */
export class NomInvalide extends Error {
  constructor() {
    super('Le nom doit faire entre 1 et 100 caractères.');
    this.name = 'NomInvalide';
  }
}

/**
 * Collections partagées dont l'utilisateur est membre (ADR 0017), et leur gestion
 * (ADR 0045) : renommer, quitter, supprimer. Les règles Firestore font la sécurité.
 */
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

  /** Renomme une collection dont on est propriétaire ; renvoie le nom retenu. */
  async renommer(collectionId: string, saisie: string): Promise<string> {
    const nom = nomCollectionValide(saisie);
    if (nom === null) throw new NomInvalide();
    await this.firestore.renommer(collectionId, nom);
    return nom;
  }

  /** Quitte une collection où l'on est éditeur ou lecteur. */
  quitter(collectionId: string, uid: string): Promise<void> {
    return this.firestore.quitter(collectionId, uid);
  }

  /**
   * Supprime une collection dont `uid` est propriétaire : ses invitations en attente et ses
   * cartes, puis la collection, par lots successifs (ADR 0045).
   */
  async supprimer(collectionId: string, uid: string): Promise<void> {
    const [cartes, invitations] = await Promise.all([
      this.firestore.lireIdCartes(collectionId),
      this.firestore.lireInvitationsEnAttente(collectionId, uid),
    ]);
    for (const lot of planSuppression(cartes, invitations)) {
      await this.firestore.supprimerLot(collectionId, lot);
    }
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
