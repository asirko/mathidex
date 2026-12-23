import {
  EnvironmentInjector,
  Injectable,
  createEnvironmentInjector,
  inject,
  runInInjectionContext,
} from '@angular/core';

/**
 * Accès à Firebase, chargé à la demande (E0-12, ADR 0026). Au premier besoin, les
 * providers AngularFire sont importés dynamiquement et fournis par un injecteur enfant
 * de l'injecteur racine : `Auth` et `Firestore` ne s'injectent que là, jamais en root.
 *
 * Un adaptateur Firebase vit dans un fichier `*.firebase.ts`, importé dynamiquement, qui
 * exporte une fabrique appelant `inject(Auth)` ou `inject(Firestore)` :
 *
 * ```ts
 * const api = inject(FirebaseService).adaptateur(() => import('./x.firebase').then((m) => m.x));
 * // puis : (await api()).methode(…)
 * ```
 */
@Injectable({ providedIn: 'root' })
export class FirebaseService {
  private readonly racine = inject(EnvironmentInjector);
  private chargement: Promise<EnvironmentInjector> | null = null;

  /** Injecteur qui fournit `Auth` et `Firestore` ; Firebase est téléchargé au premier appel. */
  injecteur(): Promise<EnvironmentInjector> {
    this.chargement ??= import('./firebase.providers').then(
      ({ providersFirebase }) =>
        createEnvironmentInjector(providersFirebase, this.racine, 'Firebase'),
      (erreur: unknown) => {
        // Téléchargement raté (réseau) : un prochain appel réessaiera.
        this.chargement = null;
        throw erreur;
      },
    );
    return this.chargement;
  }

  /**
   * Adaptateur chargé au premier appel du getter renvoyé : la fabrique est importée puis
   * exécutée dans l'injecteur Firebase, une seule fois. Après un échec, l'appel suivant
   * réessaie.
   */
  adaptateur<T>(fabrique: () => Promise<() => T>): () => Promise<T> {
    let adaptateur: Promise<T> | null = null;
    return () =>
      (adaptateur ??= this.creer(fabrique).catch((erreur: unknown) => {
        adaptateur = null;
        throw erreur;
      }));
  }

  private async creer<T>(fabrique: () => Promise<() => T>): Promise<T> {
    const [injecteur, creerAdaptateur] = await Promise.all([this.injecteur(), fabrique()]);
    return runInInjectionContext(injecteur, creerAdaptateur);
  }
}

/**
 * Abonnement synchrone à un adaptateur pas encore chargé : `abonner` est appelé dès qu'il
 * l'est, sauf si le désabonnement renvoyé a été appelé avant. `echec` reçoit l'erreur de
 * chargement.
 */
export function abonnementDiffere<A>(
  adaptateur: Promise<A>,
  abonner: (a: A) => () => void,
  echec: (erreur: unknown) => void,
): () => void {
  let arrete = false;
  let desabonner: (() => void) | null = null;
  adaptateur.then(
    (a) => {
      if (!arrete) desabonner = abonner(a);
    },
    (erreur: unknown) => {
      if (!arrete) echec(erreur);
    },
  );
  return () => {
    arrete = true;
    desabonner?.();
  };
}
