# 0026 — Firebase chargé à la demande, dans un injecteur créé au premier besoin

- **Statut** : Acceptée
- **Date** : 2026-12-23

## Contexte

Le bundle initial pesait 942 kB pour un budget de 500 kB (`angular.json`). Firebase en
représentait environ 520 kB (Firestore 306 kB, `re2js` tiré par Firestore 183 kB, Auth
117 kB…), parce que `provideFirebaseApp`, `provideAuth` et `provideFirestore` étaient dans
`app.config.ts` et que les gardes de route (dans le bundle initial) importaient des services
qui injectaient `Auth` et `Firestore`.

Toutes les pages, sauf les pages de mise au point, ont besoin d'Auth dès le démarrage : il
ne s'agit pas d'éviter le téléchargement de Firebase, mais de le sortir du bundle initial
pour que la coquille s'affiche sans l'attendre (le service worker précharge tous les
chunks, l'app reste utilisable hors ligne).

Trois découpages étaient possibles :

1. un injecteur d'environnement créé à la demande, les services restant `providedIn: 'root'` ;
2. une route parente `loadChildren` portant les providers Firebase, les services Firebase
   quittant `providedIn: 'root'` pour être fournis par cette route ;
3. abandonner AngularFire et importer dynamiquement le SDK Firebase modulaire.

## Décision

Option 1.

- `FirebaseService` (root) importe dynamiquement `core/firebase/firebase.providers.ts` au
  premier besoin et crée un `EnvironmentInjector` enfant de l'injecteur racine qui fournit
  `Auth` et `Firestore` (émulateurs compris). Un échec de téléchargement est réessayé au
  prochain appel.
- **`Auth` et `Firestore` ne s'injectent jamais en root** : aucun service, jeton ou garde
  ne fait `inject(Auth)` ou `inject(Firestore)` directement.
- Le code Firebase vit dans des **adaptateurs** `*.firebase.ts`, importés seulement par
  `import()`. Chacun exporte une fabrique qui fait `inject(Auth)` / `inject(Firestore)` et
  renvoie l'interface de son jeton (`AuthFirebase`, `CollectionsFirestore`,
  `CartesFirestore`…). Le jeton, lui, est `providedIn: 'root'` et délègue :

  ```ts
  factory: () => {
    const api = inject(FirebaseService).adaptateur(() =>
      import('./x.firebase').then((m) => m.xFirestore),
    );
    return { lire: async (id) => (await api()).lire(id) };
  },
  ```

  Une écoute synchrone (qui renvoie son désabonnement) passe par `abonnementDiffere`.
- Les tests continuent de remplacer le jeton (`useValue`) : rien ne change pour eux.
- Seuls les **types** Firebase peuvent être importés ailleurs (`import type { User } …`).

## Conséquences

- Bundle initial : 942 kB → 328 kB (transfert estimé 243 kB → 88 kB). Firebase arrive dans
  des chunks lazy, téléchargés en parallèle dès le démarrage.
- Un nouvel accès à Firebase demande un fichier `*.firebase.ts` et un jeton : un peu plus
  de code, mais la frontière existait déjà (jetons remplaçables dans les tests).
- Un import de valeur de `@angular/fire/*` ou `firebase/*` hors des `*.firebase.ts` et de
  `firebase.providers.ts` est refusé par le lint (`no-restricted-imports`, `import type`
  permis) : il remettrait Firebase dans le bundle initial, et un `inject(Firestore)` en
  root échouerait à l'exécution (`NullInjectorError`).
- Auth arrive plus tard qu'avant : toute garde qui lit l'état de connexion doit attendre
  `AuthService.attendrePret()`. Les gardes `canActivate` d'une même route démarrant
  ensemble, `modificationGuard` l'attend lui-même.
