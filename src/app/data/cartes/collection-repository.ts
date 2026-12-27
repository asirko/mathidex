import { Injectable, InjectionToken, inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { Observable, ReplaySubject, of, share, switchMap, timer } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { FirebaseService, abonnementDiffere } from '../../core/firebase/firebase.service';
import { DocumentBrut } from '../collections/collections.service';
import {
  CollectionCard,
  CollectionCardData,
  DetailsCarte,
  EstimatedPrice,
  PricePoint,
  VerifiedPrice,
  Condition,
  Variant,
  estCondition,
  estSupprimee,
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
  /** Historique recopié d'une ligne de la même version (ADR 0036) ; vide par défaut. */
  priceHistory?: PricePoint[];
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

/** Lignes de la plus ancienne à la plus récente (à égalité, par id : ordre stable). */
export function parAnciennete(lignes: readonly CollectionCard[]): CollectionCard[] {
  return [...lignes].sort(
    (a, b) => a.addedAt.getTime() - b.addedAt.getTime() || a.id.localeCompare(b.id),
  );
}

/**
 * Ligne qui reçoit un exemplaire scanné de plus (ADR 0036) : la plus ancienne ligne sans
 * état parmi `lignes` (toutes de la même version) ; `null` s'il n'y en a pas, et il faut
 * alors une nouvelle ligne : un exemplaire scanné n'a pas d'état connu.
 */
export function ligneQuiRecoit(lignes: readonly CollectionCard[]): CollectionCard | null {
  return parAnciennete(lignes).find((l) => l.condition === undefined) ?? null;
}

/**
 * Ligne « sœur » d'une version : la plus ancienne ligne de `variant` parmi `lignes`, sauf
 * celle d'id `saufId`. Une nouvelle ligne de cette version recopie son prix (ADR 0036).
 */
export function soeurDeVersion(
  lignes: readonly CollectionCard[],
  variant: Variant,
  saufId?: string,
): CollectionCard | null {
  return parAnciennete(lignes).find((l) => l.variant === variant && l.id !== saufId) ?? null;
}

/**
 * Prix d'une nouvelle ligne : celui de sa sœur s'il y en a une (le prix lu à l'instant
 * seulement si la sœur n'en a pas), avec son historique ; les lignes d'une même version
 * gardent ainsi le même prix et le même historique (ADR 0036).
 */
export function avecPrixDeLaSoeur(
  carte: NouvelleCarte,
  soeur: CollectionCard | null,
): NouvelleCarte {
  if (!soeur) return carte;
  return {
    ...carte,
    estimatedPrice: soeur.estimatedPrice ?? carte.estimatedPrice,
    priceHistory: [...soeur.priceHistory],
  };
}

/** Champs réécrits quand une ligne change de version (ADR 0036). */
export interface ChangementVersion {
  variant: Variant;
  estimatedPrice: EstimatedPrice | null;
  priceHistory: PricePoint[];
}

/**
 * Nouvelle version d'une ligne : prix et historique de sa sœur s'il y en a une, sinon le
 * prix lu (`null` s'il n'a pas pu l'être : le passage quotidien le complétera) et un
 * historique vide.
 */
export function changementVersion(
  variant: Variant,
  soeur: CollectionCard | null,
  lu: EstimatedPrice | null,
): ChangementVersion {
  if (!estVariant(variant)) throw new EcritureRefusee('Version inconnue.');
  return soeur
    ? {
        variant,
        estimatedPrice: soeur.estimatedPrice ?? lu,
        priceHistory: [...soeur.priceHistory],
      }
    : { variant, estimatedPrice: lu, priceHistory: [] };
}

/**
 * Données écrites à l'ajout d'une carte. Lève `EcritureRefusee` si la carte est invalide
 * (on n'écrit pas ce qu'on ne saurait pas relire, voir `versCollectionCard`). Les champs
 * facultatifs absents sont omis : Firestore refuse les valeurs `undefined`.
 * L'historique est vide, sauf s'il est recopié d'une ligne de la même version (ADR 0036) :
 * le premier point est ajouté par le suivi des prix (E8-02).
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
    priceHistory: [...(carte.priceHistory ?? [])],
  };
  if (carte.condition !== undefined) donnees.condition = carte.condition;
  if (carte.verifiedPrice !== undefined) donnees.verifiedPrice = carte.verifiedPrice;
  if (carte.details !== undefined) donnees.details = carte.details;
  return donnees;
}

/** Exemplaires à ajouter en une fois : lignes à créer et quantités à augmenter. */
export interface LotAjout {
  creations: CollectionCardData[];
  increments: { carteId: string; n: number }[];
}

/**
 * Répartit des exemplaires scannés (une entrée de `cartes` par version, avec sa quantité)
 * d'après les `lignes` déjà possédées de la carte (ADR 0036, ADR 0052) : sur la plus
 * ancienne ligne sans état de la version, sinon sur une nouvelle ligne, au prix de ses
 * sœurs. Lève `EcritureRefusee` si une carte est invalide : rien n'est alors écrit.
 */
export function preparerLotAjout(
  cartes: readonly NouvelleCarte[],
  lignes: readonly CollectionCard[],
  maintenant: Date,
): LotAjout {
  const lot: LotAjout = { creations: [], increments: [] };
  for (const carte of cartes) {
    const soeur = soeurDeVersion(lignes, carte.variant);
    const donnees = preparerAjout(avecPrixDeLaSoeur(carte, soeur), maintenant);
    const cible = ligneQuiRecoit(lignes.filter((l) => l.variant === carte.variant));
    if (cible) lot.increments.push({ carteId: cible.id, n: donnees.quantity });
    else lot.creations.push(donnees);
  }
  return lot;
}

/** Prix vérifié le plus élevé accepté : au-delà, c'est une faute de frappe (E8-04). */
export const PRIX_VERIFIE_MAX = 100_000;

/**
 * Changements d'une carte depuis sa fiche (E6-05, E8-04). `condition: null` retire l'état
 * (« je ne sais pas ») ; `verifiedPrice: null` retire le prix vérifié (retour au prix de
 * Cardmarket) ; un champ absent n'est pas modifié.
 */
export interface ModificationCarte {
  quantity?: number;
  condition?: Condition | null;
  verifiedPrice?: VerifiedPrice | null;
}

/**
 * Valide les changements de la fiche. Lève `EcritureRefusee` pour une quantité qui n'est
 * pas un entier ≥ 1 (pour 0, on supprime la carte), un état inconnu, un prix vérifié hors
 * de ]0 ; `PRIX_VERIFIE_MAX`] ou sans date valide, ou s'il n'y a rien à écrire.
 */
export function preparerModification(modification: ModificationCarte): ModificationCarte {
  const champs: ModificationCarte = {};
  const { quantity, condition, verifiedPrice } = modification;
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
  if (verifiedPrice === null) {
    champs.verifiedPrice = null;
  } else if (verifiedPrice !== undefined) {
    const { eur, verifiedAt } = verifiedPrice;
    if (!Number.isFinite(eur) || eur <= 0 || eur > PRIX_VERIFIE_MAX) {
      throw new EcritureRefusee('Ce prix n’est pas possible.');
    }
    if (!(verifiedAt instanceof Date) || Number.isNaN(verifiedAt.getTime())) {
      throw new EcritureRefusee('Date du prix vérifié invalide.');
    }
    champs.verifiedPrice = { eur, verifiedAt };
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

/** Document ajouté, modifié ou retiré depuis l'instantané précédent d'une écoute. */
export type ChangementCarte =
  { type: 'ajout' | 'modif'; id: string; donnees: unknown } | { type: 'retrait'; id: string };

/**
 * Instantané d'une écoute (ADR 0049, B) : l'ordre de toutes les lignes, mais seulement les
 * documents changés depuis le précédent (`docChanges()`), pour ne reconvertir qu'eux.
 */
export interface InstantaneCartes {
  /** Ids de toutes les lignes, des plus récentes aux plus anciennes. */
  ids: readonly string[];
  changements: readonly ChangementCarte[];
  /** Vrai tant que le serveur n'a pas confirmé la liste. */
  depuisLeCache?: boolean;
}

/**
 * Applique un instantané aux lignes déjà converties (`null` : document mal formé, écarté)
 * et renvoie la liste complète, dans l'ordre de `ids`. Seuls les documents changés sont
 * reconvertis ; les autres lignes restent les mêmes objets d'une liste à l'autre. Une
 * ligne marquée supprimée (ADR 0049) est écartée comme un document retiré.
 */
export function appliquerChangements(
  lignes: Map<string, CollectionCard | null>,
  { ids, changements }: InstantaneCartes,
): CollectionCard[] {
  for (const c of changements) {
    if (c.type === 'retrait' || estSupprimee(c.donnees)) lignes.delete(c.id);
    else lignes.set(c.id, versCollectionCard(c.id, c.donnees));
  }
  const cartes: CollectionCard[] = [];
  for (const id of ids) {
    const carte = lignes.get(id);
    if (carte) cartes.push(carte);
  }
  return cartes;
}

/** Accès minimal à `collections/{id}/cards`, remplaçable dans les tests. */
export interface CartesFirestore {
  /**
   * Écoute les cartes, des plus récentes aux plus anciennes. Rappelé à chaque changement
   * (y compris ceux faits sur cet appareil, avant l'accord du serveur) avec les seuls
   * documents changés ; le premier instantané les donne tous. Renvoie la fonction qui
   * arrête l'écoute.
   */
  ecouter(
    collectionId: string,
    suivant: (instantane: InstantaneCartes) => void,
    erreur: (e: unknown) => void,
  ): () => void;
  /**
   * Lignes d'une carte, toutes versions confondues, lignes marquées supprimées comprises :
   * le repository les écarte.
   */
  chercher(collectionId: string, tcgdexId: string): Promise<DocumentBrut[]>;
  /** Crée une ligne sous un id aléatoire (ADR 0036) et renvoie cet id. */
  creer(collectionId: string, donnees: CollectionCardData): Promise<string>;
  /**
   * Crée des lignes et augmente des quantités (`increment`) en un seul lot (`writeBatch`) :
   * tout est écrit, ou rien.
   */
  ajouterLot(collectionId: string, lot: LotAjout): Promise<void>;
  /**
   * Réécrit en un seul lot (`writeBatch`) les champs lus sur TCGdex de lignes existantes
   * (échoue en entier si l'une n'existe plus) : un seul instantané local pour tout le lot.
   */
  majTcgdex(collectionId: string, majs: readonly MajTcgdex[]): Promise<void>;
  /** Date du dernier passage complet des prix (`prixRelusLe` de la collection), ou `null`. */
  lirePrixRelusLe(collectionId: string): Promise<Date | null>;
  /** Note la date d'un passage complet des prix dans la collection (ADR 0048). */
  noterPrixRelus(collectionId: string, date: Date): Promise<void>;
  /**
   * Modifie la quantité, l'état ou le prix vérifié (`condition: null` et
   * `verifiedPrice: null` retirent le champ).
   */
  modifier(collectionId: string, carteId: string, champs: ModificationCarte): Promise<void>;
  /** Change la version d'une ligne, avec son prix ; retire son prix vérifié. */
  changerVersion(collectionId: string, carteId: string, champs: ChangementVersion): Promise<void>;
  /**
   * Marque une ligne supprimée (`deletedAt`, horodaté par le serveur) sans effacer le
   * document : la synchronisation par différence ne verrait pas un document effacé
   * (ADR 0049, A.2).
   */
  supprimer(collectionId: string, carteId: string): Promise<void>;
  /** Ids des lignes marquées supprimées avant `avant`. */
  supprimeesAvant(collectionId: string, avant: Date): Promise<string[]>;
  /** Efface pour de bon des lignes, en un seul lot (`writeBatch`). */
  effacer(collectionId: string, carteIds: readonly string[]): Promise<void>;
}

/**
 * Champs réécrits par le passage quotidien : prix et historique (E8-03), détails recopiés
 * de TCGdex (ADR 0034), image manquante ou anglaise (ADR 0054). Un champ absent n'est pas modifié.
 */
export type ChampsTcgdex = Partial<
  Pick<CollectionCardData, 'estimatedPrice' | 'priceHistory' | 'details' | 'imageUrl'>
>;

/** Champs TCGdex à réécrire sur une ligne. */
export interface MajTcgdex {
  carteId: string;
  champs: ChampsTcgdex;
}

/** Durée pendant laquelle l'écoute d'une collection survit au départ de son dernier abonné. */
export const GARDE_ECOUTE_MS = 10_000;

/** Nombre maximal d'écritures d'un lot Firestore (`writeBatch`). */
export const LOT_MAX = 500;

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
      chercher: async (collectionId, tcgdexId) => (await api()).chercher(collectionId, tcgdexId),
      creer: async (collectionId, donnees) => (await api()).creer(collectionId, donnees),
      ajouterLot: async (collectionId, lot) => (await api()).ajouterLot(collectionId, lot),
      majTcgdex: async (collectionId, majs) => (await api()).majTcgdex(collectionId, majs),
      lirePrixRelusLe: async (collectionId) => (await api()).lirePrixRelusLe(collectionId),
      noterPrixRelus: async (collectionId, date) =>
        (await api()).noterPrixRelus(collectionId, date),
      modifier: async (collectionId, carteId, champs) =>
        (await api()).modifier(collectionId, carteId, champs),
      changerVersion: async (collectionId, carteId, champs) =>
        (await api()).changerVersion(collectionId, carteId, champs),
      supprimer: async (collectionId, carteId) => (await api()).supprimer(collectionId, carteId),
      supprimeesAvant: async (collectionId, avant) =>
        (await api()).supprimeesAvant(collectionId, avant),
      effacer: async (collectionId, carteIds) => (await api()).effacer(collectionId, carteIds),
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
  /** Une seule écoute par collection, partagée par tous les écrans (ADR 0048). */
  private readonly ecoutes = new Map<string, Observable<CollectionCard[]>>();

  /** Cartes de la collection active, en direct ; vide sans collection active. */
  readonly cartes$: Observable<CollectionCard[]> = toObservable(this.collectionActive.active).pipe(
    switchMap((active) => (active ? this.ecouter(active.id) : of([]))),
  );

  /**
   * Cartes d'une collection, en direct, des plus récentes aux plus anciennes : toujours la
   * liste complète, où seules les lignes changées sont de nouveaux objets (ADR 0049, B).
   * Une seule écoute Firestore et une seule conversion par collection,
   * partagées par tous les abonnés ; un nouvel abonné reçoit aussitôt la dernière liste.
   * L'écoute reste ouverte `GARDE_ECOUTE_MS` après le départ du dernier abonné (passage
   * d'un écran à l'autre), et repart de zéro après une erreur.
   *
   * Une liste vide lue dans le cache local, que le serveur n'a pas confirmée, n'est pas
   * émise : l'écran reste « en chargement » au lieu d'afficher « Aucune carte ».
   */
  ecouter(collectionId: string): Observable<CollectionCard[]> {
    let ecoute = this.ecoutes.get(collectionId);
    if (!ecoute) {
      ecoute = new Observable<CollectionCard[]>((abonne) => {
        // Lignes déjà converties, propres à cette écoute (ADR 0049, B).
        const lignes = new Map<string, CollectionCard | null>();
        return this.firestore.ecouter(
          collectionId,
          (instantane) => {
            const cartes = appliquerChangements(lignes, instantane);
            if (instantane.depuisLeCache && instantane.ids.length === 0) return;
            abonne.next(cartes);
          },
          (e) => abonne.error(e),
        );
      }).pipe(
        share({
          connector: () => new ReplaySubject<CollectionCard[]>(1),
          resetOnError: true,
          resetOnComplete: true,
          resetOnRefCountZero: () => timer(GARDE_ECOUTE_MS),
        }),
      );
      this.ecoutes.set(collectionId, ecoute);
    }
    return ecoute;
  }

  /**
   * Lignes d'une carte dans la collection active, toutes versions confondues, des plus
   * anciennes aux plus récentes : ce que l'enfant en a déjà. Une seule requête, sans ouvrir
   * l'écoute de toute la collection.
   */
  async lignesDeCarte(tcgdexId: string): Promise<CollectionCard[]> {
    const active = this.collectionActive.active();
    return active ? this.chercherLignes(active.id, tcgdexId) : [];
  }

  /**
   * Ajoute des exemplaires scannés d'une même carte, une entrée par version avec sa quantité
   * (ADR 0052). Les lignes déjà là sont relues juste avant, et tout est écrit en un seul
   * lot : après un échec, réessayer n'ajoute rien en double.
   */
  async ajouterExemplaires(
    cartes: readonly NouvelleCarte[],
    maintenant = new Date(),
  ): Promise<void> {
    const collectionId = this.collectionModifiable();
    if (cartes.length === 0) throw new EcritureRefusee('Aucune carte à ajouter.');
    const { tcgdexId } = cartes[0];
    if (cartes.some((c) => c.tcgdexId !== tcgdexId)) {
      throw new EcritureRefusee('Une seule carte à la fois.');
    }
    const lignes = await this.chercherLignes(collectionId, tcgdexId);
    return this.firestore.ajouterLot(collectionId, preparerLotAjout(cartes, lignes, maintenant));
  }

  /** Crée une ligne, sans chercher de doublon (fiche : « Ajouter une version »). */
  async creerLigne(carte: NouvelleCarte, maintenant = new Date()): Promise<string> {
    const collectionId = this.collectionModifiable();
    return this.firestore.creer(collectionId, preparerAjout(carte, maintenant));
  }

  /** Change la version d'une ligne de la collection active, avec son prix (ADR 0036). */
  async changerVersion(carteId: string, champs: ChangementVersion): Promise<void> {
    if (!estVariant(champs.variant)) throw new EcritureRefusee('Version inconnue.');
    return this.firestore.changerVersion(this.collectionModifiable(), carteId, champs);
  }

  /**
   * Réécrit ce qui vient de TCGdex : prix et historique (E8-03), détails (ADR 0034), pour
   * au plus `LOT_MAX` lignes en un seul lot (ADR 0048). `collectionId` est la collection
   * dont les cartes ont été lues : si ce n'est plus la collection active (l'enfant en a
   * changé entre-temps), rien n'est écrit.
   */
  async mettreAJourDepuisTcgdex(collectionId: string, majs: readonly MajTcgdex[]): Promise<void> {
    if (this.collectionModifiable() !== collectionId) {
      throw new EcritureRefusee('La collection ouverte a changé.');
    }
    if (majs.length > LOT_MAX) throw new EcritureRefusee(`Au plus ${LOT_MAX} cartes par lot.`);
    if (majs.length === 0) return;
    return this.firestore.majTcgdex(collectionId, majs);
  }

  /** Date du dernier passage complet des prix de la collection, sur n'importe quel appareil. */
  prixRelusLe(collectionId: string): Promise<Date | null> {
    return this.firestore.lirePrixRelusLe(collectionId);
  }

  /** Note qu'un passage complet des prix a abouti (ADR 0048) ; refusé hors collection active. */
  async noterPrixRelus(collectionId: string, date: Date): Promise<void> {
    if (this.collectionModifiable() !== collectionId) {
      throw new EcritureRefusee('La collection ouverte a changé.');
    }
    return this.firestore.noterPrixRelus(collectionId, date);
  }

  /** Modifie la quantité, l'état ou le prix vérifié d'une carte de la collection active. */
  async modifier(carteId: string, modification: ModificationCarte): Promise<void> {
    const champs = preparerModification(modification);
    return this.firestore.modifier(this.collectionModifiable(), carteId, champs);
  }

  /** Supprime une carte de la collection active (suppression logique, ADR 0049). */
  async supprimer(carteId: string): Promise<void> {
    return this.firestore.supprimer(this.collectionModifiable(), carteId);
  }

  /**
   * Ids des lignes supprimées avant `avant` dans la collection active, pour les effacer
   * pour de bon ; refusé à qui n'en est pas propriétaire.
   */
  async supprimeesAvant(collectionId: string, avant: Date): Promise<string[]> {
    this.verifierProprietaire(collectionId);
    return this.firestore.supprimeesAvant(collectionId, avant);
  }

  /**
   * Efface pour de bon des lignes déjà supprimées, au plus `LOT_MAX` en un lot ; refusé à
   * qui n'est pas propriétaire de la collection active.
   */
  async effacer(collectionId: string, carteIds: readonly string[]): Promise<void> {
    this.verifierProprietaire(collectionId);
    if (carteIds.length > LOT_MAX) throw new EcritureRefusee('Lot trop grand.');
    if (carteIds.length === 0) return;
    return this.firestore.effacer(collectionId, carteIds);
  }

  private verifierProprietaire(collectionId: string): void {
    const active = this.collectionActive.active();
    if (active?.id !== collectionId || active.role !== 'owner') {
      throw new EcritureRefusee('Seul le propriétaire de la collection peut effacer des cartes.');
    }
  }

  /** Lignes lisibles d'une carte ; une ligne illisible est refusée (rien n'est écrasé). */
  private async chercherLignes(collectionId: string, tcgdexId: string): Promise<CollectionCard[]> {
    const documents = (await this.firestore.chercher(collectionId, tcgdexId)).filter(
      (d) => !estSupprimee(d.donnees),
    );
    const lignes = versCartes(documents);
    if (lignes.length < documents.length) {
      throw new EcritureRefusee('Cette carte est déjà dans la collection, mais illisible.');
    }
    return parAnciennete(lignes);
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
