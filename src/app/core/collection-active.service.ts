import { Injectable, computed, inject, signal } from '@angular/core';

import {
  CollectionPartagee,
  collectionAOuvrir,
  peutModifier,
  texteBandeau,
  versCollectionPartagee,
} from '../data/collections/collections.models';
import { CollectionsService } from '../data/collections/collections.service';
import { AuthService } from './auth.service';

/** État du chargement des collections de l'utilisateur connecté. */
export type EtatCollections = 'inactif' | 'chargement' | 'pret' | 'erreur';

/** Même collection, même nom, même rôle. */
export function memeCollection(a: CollectionPartagee | null, b: CollectionPartagee | null): boolean {
  return a === b || (a !== null && b !== null && a.id === b.id && a.name === b.name && a.role === b.role);
}

/** Clé de la collection retenue, par utilisateur (la tablette peut être partagée). */
export function cleCollectionRetenue(uid: string): string {
  return `mathidex.collectionActive.${uid}`;
}

/**
 * Collection active (E4-06, ADR 0017). Chargée à la demande par la garde des pages de la
 * coquille : la sienne, sinon la seule, sinon `doitChoisir()`. Une collection retenue
 * s'ouvre sans attendre le serveur, la liste étant relue en arrière-plan (ADR 0038). Le choix est retenu dans le
 * navigateur pour cet utilisateur (rechargement, usage hors ligne) et oublié à la
 * déconnexion, si bien qu'une nouvelle connexion suit de nouveau la règle de l'ADR.
 */
@Injectable({ providedIn: 'root' })
export class CollectionActiveService {
  private readonly auth = inject(AuthService);
  private readonly service = inject(CollectionsService);

  private readonly _etat = signal<EtatCollections>('inactif');
  private readonly _collections = signal<readonly CollectionPartagee[]>([]);
  // Égalité par contenu : la liste relue en arrière-plan ne relance pas l'écoute des cartes
  // quand la collection ouverte n'a pas changé (ADR 0038).
  private readonly _active = signal<CollectionPartagee | null>(null, { equal: memeCollection });

  /** État du chargement de la liste. */
  readonly etat = this._etat.asReadonly();
  /** Collections de l'utilisateur, triées par nom. */
  readonly collections = this._collections.asReadonly();
  /** Collection ouverte, ou `null` (choix à faire, aucune collection, pas chargé). */
  readonly active = this._active.asReadonly();
  /** Vrai si l'utilisateur peut ajouter, modifier ou supprimer des cartes ici. */
  readonly peutModifier = computed(() => {
    const active = this._active();
    return active !== null && peutModifier(active.role);
  });
  /** Vrai si l'utilisateur est propriétaire de la collection ouverte (page « Membres »). */
  readonly estProprietaire = computed(() => this._active()?.role === 'owner');
  /** Bandeau à afficher quand la collection ouverte n'est pas la sienne. */
  readonly bandeau = computed(() => texteBandeau(this._active()));

  /** uid dont les collections sont chargées (ou en cours de chargement). */
  private uid: string | null = null;
  private chargement: Promise<void> | null = null;

  /**
   * Charge les collections de l'utilisateur connecté si ce n'est pas déjà fait pour lui ;
   * remet tout à zéro si personne n'est connecté. Ne lève jamais : voir `etat()`.
   */
  assurerChargement(): Promise<void> {
    const uid = this.auth.connecte() ? (this.auth.utilisateur()?.uid ?? null) : null;
    if (uid === null) {
      this.reinitialiser();
      return Promise.resolve();
    }
    if (uid !== this.uid) this.reinitialiser();
    if (uid !== this.uid || this.chargement === null) {
      this.uid = uid;
      this.chargement = this.charger(uid);
    }
    return this.chargement;
  }

  /** Recharge la liste (nouvelle collection dans la console, erreur réseau). */
  recharger(): Promise<void> {
    this.chargement = null;
    return this.assurerChargement();
  }

  /** Ouvre une des collections de la liste et la retient pour cet utilisateur. */
  choisir(id: string): boolean {
    const collection = this._collections().find((c) => c.id === id);
    if (!collection || this.uid === null) return false;
    this._active.set(collection);
    this.retenir(this.uid, collection);
    return true;
  }

  /** À la déconnexion demandée : la prochaine connexion suivra la règle de l'ADR 0017. */
  oublier(): void {
    if (this.uid !== null) this.oublierRetenue(this.uid);
    this.reinitialiser();
  }

  private charger(uid: string): Promise<void> {
    const retenue = this.lireRetenue(uid);
    if (this._active() === null && retenue) {
      // Collection retenue (ADR 0038) : ouverte tout de suite, la liste est relue en
      // arrière-plan ; si on n'en est plus membre, `active()` passe à `null`.
      this._collections.set([retenue]);
      this._active.set(retenue);
      this._etat.set('pret');
      void this.lireListe(uid, retenue);
      return Promise.resolve();
    }
    // Rechargement avec une collection déjà ouverte : elle reste affichée pendant ce temps.
    if (this._active() === null) this._etat.set('chargement');
    return this.lireListe(uid, retenue);
  }

  private async lireListe(uid: string, retenue: CollectionPartagee | null): Promise<void> {
    let collections: CollectionPartagee[];
    try {
      collections = await this.service.mesCollections(uid);
    } catch {
      if (uid !== this.uid) return;
      // Hors ligne : on garde la collection ouverte ou retenue, les règles protègent les données.
      const repli = this._active() ?? retenue;
      if (repli) {
        if (this._collections().length === 0) this._collections.set([repli]);
        this._active.set(repli);
        this._etat.set('pret');
      } else {
        this._etat.set('erreur');
        this.chargement = null;
      }
      return;
    }
    if (uid !== this.uid) return;

    const idPrefere = this._active()?.id ?? retenue?.id ?? null;
    const active = collectionAOuvrir(collections, idPrefere);
    this._collections.set(collections);
    this._active.set(active);
    // Collection supprimée ou quittée (ADR 0045) : plus rien à rouvrir au prochain démarrage.
    if (active) this.retenir(uid, active);
    else this.oublierRetenue(uid);
    this._etat.set('pret');
  }

  private reinitialiser(): void {
    this.uid = null;
    this.chargement = null;
    this._collections.set([]);
    this._active.set(null);
    this._etat.set('inactif');
  }

  private lireRetenue(uid: string): CollectionPartagee | null {
    try {
      const brut = localStorage.getItem(cleCollectionRetenue(uid));
      if (!brut) return null;
      const { id, name, role } = JSON.parse(brut) as Partial<CollectionPartagee>;
      return typeof id === 'string'
        ? versCollectionPartagee(id, { name, members: { [uid]: role } }, uid)
        : null;
    } catch {
      return null;
    }
  }

  private oublierRetenue(uid: string): void {
    try {
      localStorage.removeItem(cleCollectionRetenue(uid));
    } catch {
      // Stockage indisponible : rien n'avait été retenu.
    }
  }

  private retenir(uid: string, collection: CollectionPartagee): void {
    try {
      localStorage.setItem(cleCollectionRetenue(uid), JSON.stringify(collection));
    } catch {
      // Stockage plein ou interdit : le choix vaudra pour cette page seulement.
    }
  }
}
