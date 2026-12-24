import { Injectable, InjectionToken, inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { Observable, of, switchMap } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { FirebaseService, abonnementDiffere } from '../../core/firebase/firebase.service';
import { DocumentBrut } from '../collections/collections.service';
import {
  CollectionCard,
  CollectionCardData,
  DetailsCarte,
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
  /** Recopiés de la fiche TCGdex quand elle a pu être lue (ADR 0034). */
  details?: DetailsCarte;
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
  if (carte.details !== undefined) donnees.details = carte.details;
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
  /** Réécrit les champs lus sur TCGdex d'une carte existante (échoue si elle n'existe plus). */
  majTcgdex(collectionId: string, carteId: string, champs: ChampsTcgdex): Promise<void>;
  /** Modifie la quantité ou l'état (`condition: null` retire le champ). */
  modifier(collectionId: string, carteId: string, champs: ModificationCarte): Promise<void>;
  supprimer(collectionId: string, carteId: string): Promise<void>;
}

/**
 * Champs réécrits par le passage quotidien : prix et historique (E8-03), détails recopiés
 * de TCGdex (ADR 0034). Un champ absent n'est pas modifié.
 */
export type ChampsTcgdex = Partial<
  Pick<CollectionCardData, 'estimatedPrice' | 'priceHistory' | 'details'>
>;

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
      majTcgdex: async (collectionId, carteId, champs) =>
        (await api()).majTcgdex(collectionId, carteId, champs),
      modifier: async (collectionId, carteId, champs) =>
        (await api()).modifier(collectionId, carteId, champs),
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
   * Réécrit ce qui vient de TCGdex : prix et historique (E8-03), détails (ADR 0034).
   * `collectionId` est la collection dont la carte a été lue : si ce n'est plus la
   * collection active (l'enfant en a changé entre-temps), rien n'est écrit.
   */
  async mettreAJourDepuisTcgdex(
    collectionId: string,
    carteId: string,
    champs: ChampsTcgdex,
  ): Promise<void> {
    if (this.collectionModifiable() !== collectionId) {
      throw new EcritureRefusee('La collection ouverte a changé.');
    }
    return this.firestore.majTcgdex(collectionId, carteId, champs);
  }

  /** Modifie la quantité ou l'état d'une carte de la collection active (E6-05). */
  async modifier(carteId: string, modification: ModificationCarte): Promise<void> {
    const champs = preparerModification(modification);
    return this.firestore.modifier(this.collectionModifiable(), carteId, champs);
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
