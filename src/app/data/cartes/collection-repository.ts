import { Injectable, InjectionToken, inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { Observable, of, switchMap } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { FirebaseService, abonnementDiffere } from '../../core/firebase/firebase.service';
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
 * Id du document d'une carte : `<tcgdexId>_<variant>` (ADR 0023). Deux exemplaires de la
 * même carte dans la même variante ont le même id : c'est ce qui repère un doublon.
 * Lève `EcritureRefusee` si l'id ne serait pas un id de document Firestore valide.
 */
export function idCarte(tcgdexId: string, variant: Variant): string {
  if (!texteValide(tcgdexId) || tcgdexId.includes('/') || !estVariant(variant)) {
    throw new EcritureRefusee('Carte invalide : elle ne peut pas être ajoutée.');
  }
  return `${tcgdexId}_${variant}`;
}

/** Issue d'un ajout : la carte est créée, ou elle était déjà là et rien n'est écrit. */
export type ResultatAjout =
  | { statut: 'ajoutee'; id: string }
  | { statut: 'dejaPresente'; carte: CollectionCard };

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

/**
 * Changements d'une carte depuis sa fiche (E6-05). `condition: null` retire l'état
 * (« je ne sais pas ») ; un champ absent n'est pas modifié.
 */
export interface ModificationCarte {
  quantity?: number;
  condition?: Condition | null;
}

/**
 * Valide les changements de la fiche. Lève `EcritureRefusee` pour une quantité qui n'est
 * pas un entier ≥ 1 (pour 0, on supprime la carte), un état inconnu, ou s'il n'y a rien
 * à écrire.
 */
export function preparerModification(modification: ModificationCarte): ModificationCarte {
  const champs: ModificationCarte = {};
  const { quantity, condition } = modification;
  if (quantity !== undefined) {
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new EcritureRefusee('Il faut au moins un exemplaire : sinon, retire la carte.');
    }
    champs.quantity = quantity;
  }
  if (condition !== undefined) {
    if (condition !== null && !estCondition(condition)) {
      throw new EcritureRefusee('État de la carte inconnu.');
    }
    champs.condition = condition;
  }
  if (Object.keys(champs).length === 0) throw new EcritureRefusee('Rien à modifier.');
  return champs;
}

/**
 * Écritures d'un changement de variante (ADR 0023) : l'id de la carte change.
 * - `deplacement` : la variante n'est pas encore dans la collection ; la carte est
 *   recréée sous son nouvel id et l'ancienne supprimée.
 * - `fusion` : la variante y est déjà ; ses exemplaires s'ajoutent à cette carte et
 *   l'ancienne est supprimée.
 */
export type ChangementVariante =
  | { type: 'deplacement'; ancienId: string; nouvelId: string; donnees: CollectionCardData }
  | {
      type: 'fusion';
      ancienId: string;
      nouvelId: string;
      champs: { quantity: number; condition?: Condition };
    };

/**
 * Prépare le passage de `carte` à la `variante` donnée. `existante` : la carte déjà dans
 * la collection sous le nouvel id, ou `null`. `estimation` : le prix de la nouvelle
 * variante (le prix dépend de la variante, ADR 0022), `null` s'il est inconnu.
 *
 * - Déplacement : la date d'ajout, la quantité et l'état sont gardés. Le prix vérifié et
 *   l'historique, propres à l'ancienne variante, ne le sont pas ; l'historique repart vide
 *   comme à l'ajout.
 * - Fusion : la carte existante garde ses prix et sa date ; les quantités s'additionnent ;
 *   elle garde son état, ou prend celui de la carte fusionnée si elle n'en a pas.
 */
export function planifierChangementVariante(
  carte: CollectionCard,
  variante: Variant,
  existante: CollectionCard | null,
  estimation: EstimatedPrice | null,
): ChangementVariante {
  if (!estVariant(variante) || variante === carte.variant) {
    throw new EcritureRefusee('La carte est déjà dans cette version.');
  }
  const ancienId = carte.id;
  const nouvelId = idCarte(carte.tcgdexId, variante);

  if (existante) {
    const champs: { quantity: number; condition?: Condition } = {
      quantity: existante.quantity + carte.quantity,
    };
    const condition = existante.condition ?? carte.condition;
    if (condition !== undefined) champs.condition = condition;
    return { type: 'fusion', ancienId, nouvelId, champs };
  }

  const donnees: CollectionCardData = {
    tcgdexId: carte.tcgdexId,
    setId: carte.setId,
    localId: carte.localId,
    name: carte.name,
    imageUrl: carte.imageUrl,
    variant: variante,
    quantity: carte.quantity,
    addedAt: carte.addedAt,
    estimatedPrice: estimation,
    priceHistory: [],
  };
  if (carte.condition !== undefined) donnees.condition = carte.condition;
  return { type: 'deplacement', ancienId, nouvelId, donnees };
}

/**
 * Issue d'un changement de variante : fait (avec le nouvel id de la carte), ou en attente
 * de confirmation parce que cette variante est déjà dans la collection.
 */
export type ResultatChangementVariante =
  | { statut: 'change'; id: string }
  | { statut: 'dejaPresente'; carte: CollectionCard };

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
  /** Données d'une carte, ou `null` si son document n'existe pas. */
  lire(collectionId: string, carteId: string): Promise<unknown>;
  /** Crée la carte sous l'id donné. */
  creer(collectionId: string, carteId: string, donnees: CollectionCardData): Promise<void>;
  /** Ajoute `n` à la quantité, sans lire le document (`increment`). */
  incrementer(collectionId: string, carteId: string, n: number): Promise<void>;
  /** Remplace les champs de prix d'une carte existante (échoue si elle n'existe plus). */
  majPrix(collectionId: string, carteId: string, prix: PrixCarte): Promise<void>;
  /** Modifie la quantité ou l'état (`condition: null` retire le champ). */
  modifier(collectionId: string, carteId: string, champs: ModificationCarte): Promise<void>;
  /** Applique un changement de variante en un seul lot : écriture de la nouvelle, suppression. */
  changerVariante(collectionId: string, changement: ChangementVariante): Promise<void>;
  supprimer(collectionId: string, carteId: string): Promise<void>;
}

/** Champs de prix réécrits par le rafraîchissement des estimations (E8-03). */
export type PrixCarte = Pick<CollectionCardData, 'estimatedPrice' | 'priceHistory'>;

export const CARTES_FIRESTORE = new InjectionToken<CartesFirestore>('CARTES_FIRESTORE', {
  providedIn: 'root',
  // Firestore chargé à la demande (ADR 0026) : l'adaptateur vit dans `cartes.firebase.ts`.
  factory: () => {
    const api = inject(FirebaseService).adaptateur(() =>
      import('./cartes.firebase').then((m) => m.cartesFirestore),
    );
    return {
      ecouter: (collectionId, suivant, erreur) =>
        abonnementDiffere(api(), (a) => a.ecouter(collectionId, suivant, erreur), erreur),
      lire: async (collectionId, carteId) => (await api()).lire(collectionId, carteId),
      creer: async (collectionId, carteId, donnees) =>
        (await api()).creer(collectionId, carteId, donnees),
      incrementer: async (collectionId, carteId, n) =>
        (await api()).incrementer(collectionId, carteId, n),
      majPrix: async (collectionId, carteId, prix) =>
        (await api()).majPrix(collectionId, carteId, prix),
      modifier: async (collectionId, carteId, champs) =>
        (await api()).modifier(collectionId, carteId, champs),
      changerVariante: async (collectionId, changement) =>
        (await api()).changerVariante(collectionId, changement),
      supprimer: async (collectionId, carteId) => (await api()).supprimer(collectionId, carteId),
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

  /**
   * Ajoute une carte à la collection active. Si la même carte (même `tcgdexId`, même
   * variante) y est déjà, rien n'est écrit et elle est renvoyée : à l'écran de demander
   * confirmation, puis d'appeler `incrementerQuantite` (ADR 0023).
   */
  async ajouter(carte: NouvelleCarte, maintenant = new Date()): Promise<ResultatAjout> {
    const collectionId = this.collectionModifiable();
    const donnees = preparerAjout(carte, maintenant);
    const id = idCarte(donnees.tcgdexId, donnees.variant);

    const existante = await this.firestore.lire(collectionId, id);
    if (existante !== null) {
      const lue = versCollectionCard(id, existante);
      if (!lue) {
        throw new EcritureRefusee('Cette carte est déjà dans la collection, mais illisible.');
      }
      return { statut: 'dejaPresente', carte: lue };
    }

    await this.firestore.creer(collectionId, id, donnees);
    return { statut: 'ajoutee', id };
  }

  /** Ajoute `n` exemplaires (1 par défaut) à une carte de la collection active. */
  async incrementerQuantite(carteId: string, n = 1): Promise<void> {
    if (!Number.isInteger(n) || n < 1) {
      throw new EcritureRefusee('La quantité ajoutée doit être un entier positif.');
    }
    return this.firestore.incrementer(this.collectionModifiable(), carteId, n);
  }

  /**
   * Remplace l'estimation et l'historique des prix d'une carte (E8-03). `collectionId` est
   * la collection dont la carte a été lue : si ce n'est plus la collection active (l'enfant
   * en a changé entre-temps), rien n'est écrit.
   */
  async mettreAJourPrix(collectionId: string, carteId: string, prix: PrixCarte): Promise<void> {
    if (this.collectionModifiable() !== collectionId) {
      throw new EcritureRefusee('La collection ouverte a changé.');
    }
    return this.firestore.majPrix(collectionId, carteId, prix);
  }

  /** Modifie la quantité ou l'état d'une carte de la collection active (E6-05). */
  async modifier(carteId: string, modification: ModificationCarte): Promise<void> {
    const champs = preparerModification(modification);
    return this.firestore.modifier(this.collectionModifiable(), carteId, champs);
  }

  /**
   * Passe une carte de la collection active dans une autre variante (E6-05, ADR 0023).
   * Si cette variante y est déjà, rien n'est écrit sans `fusionner` : la carte existante
   * est renvoyée pour que l'écran demande confirmation, puis rappelle avec `fusionner`.
   * `estimation` : prix de la nouvelle variante, lu par l'appelant (`PrixEstimeService`).
   */
  async changerVariante(
    carte: CollectionCard,
    variante: Variant,
    estimation: EstimatedPrice | null,
    fusionner = false,
  ): Promise<ResultatChangementVariante> {
    const collectionId = this.collectionModifiable();
    const nouvelId = idCarte(carte.tcgdexId, variante);
    if (variante === carte.variant) return { statut: 'change', id: carte.id };

    const brute = await this.firestore.lire(collectionId, nouvelId);
    let existante: CollectionCard | null = null;
    if (brute !== null) {
      existante = versCollectionCard(nouvelId, brute);
      if (!existante) {
        throw new EcritureRefusee('Cette version est déjà dans la collection, mais illisible.');
      }
      if (!fusionner) return { statut: 'dejaPresente', carte: existante };
    }

    await this.firestore.changerVariante(
      collectionId,
      planifierChangementVariante(carte, variante, existante, estimation),
    );
    return { statut: 'change', id: nouvelId };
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
