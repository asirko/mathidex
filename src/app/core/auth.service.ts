import { DestroyRef, Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import type { User } from '@angular/fire/auth';

import { CollectionsService } from '../data/collections/collections.service';
import { FirebaseService, abonnementDiffere } from './firebase/firebase.service';
import {
  EtatAcces,
  OrigineVerification,
  ResultatVerification,
  classerErreurVerification,
  etatApresVerification,
} from './acces';

/** Accès minimal à Firebase Auth, remplaçable dans les tests. */
export interface AuthFirebase {
  /** Appelle `cb` avec l'état initial puis à chaque changement ; renvoie le désabonnement. */
  surChangement(cb: (utilisateur: User | null) => void): () => void;
  /** Popup Google ; renvoie l'utilisateur connecté. */
  connexionGoogle(): Promise<User>;
  /** Connexion par un jeton Google : la connexion de test des émulateurs (ADR 0040). */
  connexionJeton(jeton: string): Promise<User>;
  deconnexion(): Promise<void>;
  /** Arrête Firestore et efface son cache local (ADR 0038) : la page doit être rechargée. */
  viderCacheLocal(): Promise<void>;
}

/** Recharge l'app à l'URL donnée (chargement complet), remplaçable dans les tests. */
export const RECHARGER_PAGE = new InjectionToken<(url: string) => void>('RECHARGER_PAGE', {
  providedIn: 'root',
  factory: () => (url) => document.location.assign(url),
});

/** Firebase Auth chargé à la demande (ADR 0026) : l'adaptateur vit dans `auth.firebase.ts`. */
export const AUTH_FIREBASE = new InjectionToken<AuthFirebase>('AUTH_FIREBASE', {
  providedIn: 'root',
  factory: () => {
    const api = inject(FirebaseService).adaptateur(() =>
      import('./auth.firebase').then((m) => m.authFirebase),
    );
    return {
      surChangement: (cb) =>
        abonnementDiffere(api(), (a) => a.surChangement(cb), (erreur) => {
          // Firebase introuvable (hors ligne sans cache) : on part déconnecté plutôt que
          // de bloquer les gardes de route.
          console.error('Firebase Auth indisponible', erreur);
          cb(null);
        }),
      connexionGoogle: async () => (await api()).connexionGoogle(),
      connexionJeton: async (jeton) => (await api()).connexionJeton(jeton),
      deconnexion: async () => (await api()).deconnexion(),
      viderCacheLocal: async () => (await api()).viderCacheLocal(),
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

/** Compte refusé à la dernière tentative : seul son e-mail est gardé, pour l'afficher. */
export interface CompteRefuse {
  email: string | null;
}

/**
 * Utilisateur courant et connexion Google (E4-01), avec le contrôle d'accès (E4-03) : après
 * la connexion comme à la restauration d'une session, la requête « mes collections » doit
 * être acceptée par les règles Firestore (liste blanche, ADR 0003). Sinon la session est
 * fermée et `refus()` donne le compte refusé. Une session restaurée est admise sans attendre
 * ce contrôle, qui se fait en arrière-plan (ADR 0038). La collection active relève de E4-06.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly firebase = inject(AUTH_FIREBASE);
  private readonly collections = inject(CollectionsService);
  private readonly rechargerPage = inject(RECHARGER_PAGE);
  private readonly _utilisateur = signal<User | null>(null);
  private readonly _acces = signal<EtatAcces>('aucun');
  private readonly _refus = signal<CompteRefuse | null>(null);
  private readonly _pret = signal(false);

  /** Utilisateur Firebase, ou `null`. Il n'a accès à l'app que si `connecte()` est vrai. */
  readonly utilisateur = this._utilisateur.asReadonly();
  /** État du contrôle d'accès de cet utilisateur. */
  readonly acces = this._acces.asReadonly();
  /** Dernier compte refusé (hors liste blanche), jusqu'à la prochaine tentative. */
  readonly refus = this._refus.asReadonly();
  /** Vrai dès que l'état initial est connu : session restaurée, ou aucune. */
  readonly pret = this._pret.asReadonly();
  /** Connecté et autorisé : l'app peut s'ouvrir. */
  readonly connecte = computed(() => this._utilisateur() !== null && this._acces() === 'autorise');

  /** Popup Google ouverte : `seConnecter` fera lui-même le contrôle. */
  private connexionEnCours = false;
  /** Page d'invitation ouverte : un compte refusé reste connecté (ADR 0024). */
  private garderHorsListe = false;
  /** Change avec l'utilisateur : un contrôle d'un utilisateur précédent est ignoré. */
  private generation = 0;

  private signalerPret: () => void = () => undefined;
  private readonly promessePret = new Promise<void>((resoudre) => (this.signalerPret = resoudre));

  constructor() {
    const desabonner = this.firebase.surChangement((utilisateur) =>
      this.surChangement(utilisateur),
    );
    inject(DestroyRef).onDestroy(desabonner);
  }

  /** Se résout dès que `pret()` est vrai : les gardes de route l'attendent (pas de flash). */
  attendrePret(): Promise<void> {
    return this.promessePret;
  }

  /**
   * Ouvre la connexion Google puis contrôle l'accès. Renvoie `true` si l'app peut s'ouvrir,
   * `false` si la popup a été abandonnée ou le compte refusé (voir `refus()`). Lève l'erreur
   * si la connexion ou le contrôle échoue (réseau…) ; la session reste alors ouverte, et un
   * nouvel appel relance seulement le contrôle.
   */
  seConnecter(): Promise<boolean> {
    return this.connecterAvec(() => this.firebase.connexionGoogle());
  }

  /**
   * Comme `seConnecter`, avec un jeton Google au lieu de la popup : la connexion de test
   * des émulateurs (ADR 0040), même contrôle d'accès.
   */
  seConnecterAvecJeton(jeton: string): Promise<boolean> {
    return this.connecterAvec(() => this.firebase.connexionJeton(jeton));
  }

  private async connecterAvec(ouvrir: () => Promise<User>): Promise<boolean> {
    this._refus.set(null);
    const actuel = this._utilisateur();
    if (actuel && this._acces() === 'echec') return this.controlerConnexion(actuel);

    let utilisateur: User;
    this.connexionEnCours = true;
    try {
      utilisateur = await ouvrir();
    } catch (erreur) {
      if (estAnnulationConnexion(erreur)) return false;
      throw erreur;
    } finally {
      this.connexionEnCours = false;
    }
    this.changerUtilisateur(utilisateur);
    return this.controlerConnexion(utilisateur);
  }

  /**
   * Déconnexion demandée : ferme la session, efface le cache local de Firestore (la tablette
   * peut être partagée, ADR 0038) puis recharge l'app à `apres` (par défaut la page
   * courante), Firestore n'étant plus utilisable une fois son cache effacé.
   */
  async seDeconnecter(apres?: string): Promise<void> {
    await this.firebase.deconnexion();
    try {
      await this.firebase.viderCacheLocal();
    } catch (erreur) {
      // Cache ouvert dans un autre onglet, Firebase introuvable… : la session est fermée.
      console.error('Cache Firestore non effacé', erreur);
    }
    this.rechargerPage(apres ?? document.location.pathname + document.location.search);
  }

  /**
   * Page d'invitation (E4-09, ADR 0024) : tant que `actif` est vrai, un compte hors liste
   * blanche reste connecté (`utilisateur()` renseigné, `acces()` à `refuse`, `connecte()`
   * faux) pour pouvoir accepter. À la sortie, un compte toujours refusé est déconnecté.
   */
  garderSessionHorsListe(actif: boolean): void {
    this.garderHorsListe = actif;
    if (!actif && this._utilisateur() !== null && this._acces() === 'refuse') {
      void this.firebase.deconnexion().catch(() => undefined);
    }
  }

  /**
   * Relance le contrôle d'accès de l'utilisateur courant, par exemple juste après avoir
   * accepté une invitation. Renvoie `true` s'il est désormais autorisé ; lève l'erreur si
   * le contrôle n'aboutit pas (réseau…).
   */
  reverifier(): Promise<boolean> {
    const utilisateur = this._utilisateur();
    return utilisateur ? this.controlerConnexion(utilisateur) : Promise.resolve(false);
  }

  private surChangement(utilisateur: User | null): void {
    const memeUtilisateur = utilisateur?.uid === this._utilisateur()?.uid;
    this.changerUtilisateur(utilisateur);
    if (!utilisateur) {
      this._acces.set('aucun');
      this.marquerPret();
    } else if (memeUtilisateur) {
      // Déjà pris en charge (par `seConnecter`, ou jeton rafraîchi) : rien à refaire.
    } else if (this.connexionEnCours) {
      this._acces.set('verification');
    } else if (this.garderHorsListe) {
      // Page d'invitation : un compte hors liste doit y rester connecté mais pas entrer
      // dans l'app, on attend donc le contrôle.
      this._acces.set('verification');
      void this.controler(utilisateur, 'session');
    } else {
      // Session restaurée (ADR 0038) : l'app s'ouvre sans attendre le serveur, le contrôle
      // se fait en arrière-plan et ferme la session si les règles la refusent.
      this._acces.set('autorise');
      this.marquerPret();
      void this.controler(utilisateur, 'session');
    }
  }

  private changerUtilisateur(utilisateur: User | null): void {
    if (utilisateur?.uid !== this._utilisateur()?.uid) this.generation++;
    this._utilisateur.set(utilisateur);
  }

  private async controlerConnexion(utilisateur: User): Promise<boolean> {
    const issue = await this.controler(utilisateur, 'connexion');
    if (issue?.etat === 'echec') throw issue.erreur;
    return issue?.etat === 'autorise';
  }

  /** Lecture de contrôle, puis état d'accès ; `null` si l'utilisateur a changé entre-temps. */
  private async controler(
    utilisateur: User,
    origine: OrigineVerification,
  ): Promise<{ etat: EtatAcces; erreur: unknown } | null> {
    const generation = this.generation;
    if (origine === 'connexion') this._acces.set('verification');
    let resultat: ResultatVerification = 'autorise';
    let erreur: unknown = null;
    try {
      await this.collections.mesCollections(utilisateur.uid);
    } catch (e) {
      erreur = e;
      resultat = classerErreurVerification(e);
    }
    if (generation !== this.generation) return null;

    const etat = etatApresVerification(resultat, origine);
    this._acces.set(etat);
    if (etat === 'refuse' && !this.garderHorsListe) {
      this._refus.set({ email: utilisateur.email });
      try {
        await this.firebase.deconnexion();
      } catch {
        // Session pas fermée : `connecte()` reste faux tant que l'accès est refusé.
      }
    }
    this.marquerPret();
    return { etat, erreur };
  }

  private marquerPret(): void {
    this._pret.set(true);
    this.signalerPret();
  }
}
