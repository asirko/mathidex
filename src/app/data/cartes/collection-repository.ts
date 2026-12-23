import { Injectable, InjectionToken, inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import {
  Firestore,
  collection,
  deleteDoc,
  doc,
  increment,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from '@angular/fire/firestore';
import { Observable, of, switchMap } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { DocumentBrut } from '../collections/collections.service';
import {
  CollectionCard,
  CollectionCardData,
  EstimatedPrice,
  VerifiedPrice,
  Condition,
  Variant,
  estCondition,
  estVariant,
  versCollectionCard,
} from './collection-card.models';

/** Carte à ajouter : `addedAt` et l'historique sont fixés par le repository. */
export interface NouvelleCarte {
  tcgdexId: string;
  setId: string;
  localId: string;
  name: string;
  imageUrl: string;
  variant: Variant;
  /** 1 par défaut. */
  quantity?: number;
  condition?: Condition;
  estimatedPrice: EstimatedPrice | null;
  verifiedPrice?: VerifiedPrice;
}

/** Erreur levée avant toute écriture, avec un message affichable. */
export class EcritureRefusee extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EcritureRefusee';
  }
}

function texteValide(valeur: unknown): boolean {
  return typeof valeur === 'string' && valeur.trim() !== '';
}

/**
 * Données écrites à l'ajout d'une carte. Lève `EcritureRefusee` si la carte est invalide
 * (on n'écrit pas ce qu'on ne saurait pas relire, voir `versCollectionCard`). Les champs
 * facultatifs absents sont omis : Firestore refuse les valeurs `undefined`.
 * L'historique est vide : le premier point est ajouté par le suivi des prix (E8-02).
 */
export function preparerAjout(carte: NouvelleCarte, maintenant: Date): CollectionCardData {
  const quantity = carte.quantity ?? 1;
  if (
    !texteValide(carte.tcgdexId) ||
    !texteValide(carte.setId) ||
    !texteValide(carte.localId) ||
    !texteValide(carte.name) ||
    typeof carte.imageUrl !== 'string' ||
    !estVariant(carte.variant) ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    (carte.condition !== undefined && !estCondition(carte.condition))
  ) {
    throw new EcritureRefusee('Carte invalide : elle ne peut pas être ajoutée.');
  }

  const donnees: CollectionCardData = {
    tcgdexId: carte.tcgdexId,
    setId: carte.setId,
    localId: carte.localId,
    name: carte.name,
    imageUrl: carte.imageUrl,
    variant: carte.variant,
    quantity,
    addedAt: maintenant,
    estimatedPrice: carte.estimatedPrice,
    priceHistory: [],
  };
  if (carte.condition !== undefined) donnees.condition = carte.condition;
  if (carte.verifiedPrice !== undefined) donnees.verifiedPrice = carte.verifiedPrice;
  return donnees;
}

/** Cartes lisibles d'une liste de documents ; les documents mal formés sont écartés. */
export function versCartes(documents: readonly DocumentBrut[]): CollectionCard[] {
  return documents
    .map((d) => versCollectionCard(d.id, d.donnees))
    .filter((c): c is CollectionCard => c !== null);
}

/** Accès minimal à `collections/{id}/cards`, remplaçable dans les tests. */
export interface CartesFirestore {
  /**
   * Écoute les cartes, des plus récentes aux plus anciennes. Rappelé à chaque changement
   * (y compris ceux faits sur cet appareil, avant l'accord du serveur). Renvoie la
   * fonction qui arrête l'écoute.
   */
  ecouter(
    collectionId: string,
    suivant: (documents: DocumentBrut[]) => void,
    erreur: (e: unknown) => void,
  ): () => void;
  /** Crée la carte et renvoie l'id de son document, choisi sur l'appareil. */
  creer(collectionId: string, donnees: CollectionCardData): Promise<string>;
  /** Ajoute `n` à la quantité, sans lire le document (`increment`). */
  incrementer(collectionId: string, carteId: string, n: number): Promise<void>;
  supprimer(collectionId: string, carteId: string): Promise<void>;
}

export const CARTES_FIRESTORE = new InjectionToken<CartesFirestore>('CARTES_FIRESTORE', {
  providedIn: 'root',
  factory: () => {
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
      creer: async (collectionId, donnees) => {
        // Id choisi ici : connu tout de suite, même avant la réponse du serveur.
        const ref = doc(cartes(collectionId));
        await setDoc(ref, donnees);
        return ref.id;
      },
      incrementer: (collectionId, carteId, n) =>
        updateDoc(doc(cartes(collectionId), carteId), { quantity: increment(n) }),
      supprimer: (collectionId, carteId) => deleteDoc(doc(cartes(collectionId), carteId)),
    };
  },
});

/**
 * Cartes de la collection active (E6-02, ADR 0017, ADR 0019). Les écritures sont refusées
 * ici sans collection active ou pour un lecteur ; les règles Firestore les refuseraient
 * de toute façon.
 */
@Injectable({ providedIn: 'root' })
export class CollectionRepository {
  private readonly firestore = inject(CARTES_FIRESTORE);
  private readonly collectionActive = inject(CollectionActiveService);

  /** Cartes de la collection active, en direct ; vide sans collection active. */
  readonly cartes$: Observable<CollectionCard[]> = toObservable(this.collectionActive.active).pipe(
    switchMap((active) => (active ? this.ecouter(active.id) : of([]))),
  );

  /** Cartes d'une collection, en direct, des plus récentes aux plus anciennes. */
  ecouter(collectionId: string): Observable<CollectionCard[]> {
    return new Observable<CollectionCard[]>((abonne) =>
      this.firestore.ecouter(
        collectionId,
        (documents) => abonne.next(versCartes(documents)),
        (e) => abonne.error(e),
      ),
    );
  }

  /** Ajoute une carte à la collection active ; renvoie l'id de son document. */
  async ajouter(carte: NouvelleCarte, maintenant = new Date()): Promise<string> {
    const collectionId = this.collectionModifiable();
    return this.firestore.creer(collectionId, preparerAjout(carte, maintenant));
  }

  /** Ajoute `n` exemplaires (1 par défaut) à une carte de la collection active. */
  async incrementerQuantite(carteId: string, n = 1): Promise<void> {
    if (!Number.isInteger(n) || n < 1) {
      throw new EcritureRefusee('La quantité ajoutée doit être un entier positif.');
    }
    return this.firestore.incrementer(this.collectionModifiable(), carteId, n);
  }

  /** Supprime une carte de la collection active. */
  async supprimer(carteId: string): Promise<void> {
    return this.firestore.supprimer(this.collectionModifiable(), carteId);
  }

  private collectionModifiable(): string {
    const active = this.collectionActive.active();
    if (!active) throw new EcritureRefusee('Aucune collection ouverte.');
    if (!this.collectionActive.peutModifier()) {
      throw new EcritureRefusee(`Tu peux seulement regarder la collection de ${active.name}.`);
    }
    return active.id;
  }
}
