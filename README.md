# Mathidex

Application web (PWA) pour recenser une collection de cartes Pokémon en français, sur
tablette : on photographie une carte, l'app la reconnaît (OCR dans le navigateur), l'ajoute
à la collection et estime son prix.

- **Front** : Angular 22 (standalone, signals, SCSS), PWA installable.
- **Back** : Firebase plan Spark (gratuit) : Hosting, Firestore, Authentication Google.
  Aucun code serveur, aucune photo stockée.
- **Données cartes et prix** : [TCGdex](https://tcgdex.dev) (langue `fr`).
- **OCR** : Tesseract.js, exécuté dans le navigateur.

La documentation du projet (décisions d'architecture, backlog, tâches en cours) est dans
[`docs/`](docs/README.md).

## Prérequis

- **Node.js 24** (voir [`.nvmrc`](.nvmrc)) et npm 11.
- **Java 21 ou plus**, uniquement pour les émulateurs Firebase.
- Rien à installer en global : tous les outils (`ng`, `firebase`) sont des dépendances du
  projet, appelés via `npx` ou les scripts npm.

## Installation

```powershell
npm ci
```

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm start` | Serveur de développement sur http://localhost:4200 (branché sur les émulateurs) |
| `npm run emulators` | Émulateurs Auth, Firestore et Hosting (interface sur http://localhost:4000) |
| `npm test` | Tests unitaires (Vitest) |
| `npm run test:rules` | Tests des règles Firestore (démarre l'émulateur Firestore tout seul) |
| `npm run lint` | Lint (angular-eslint) |
| `npm run build` | Build de production dans `dist/mathidex/browser` |
| `npm run deploy` | Build puis déploiement manuel (Hosting + règles Firestore) |
| `npm run firebase -- <commande>` | N'importe quelle commande Firebase CLI, ex. `npm run firebase -- login` |

### Développer en local

1. Dans un terminal : `npm run emulators`.
2. Dans un autre : `npm start`.

En développement, l'app utilise les émulateurs, pas le vrai projet. La connexion Google y
est simulée : l'émulateur Auth propose de créer un faux compte. Pour qu'il ait accès aux
données, créez dans l'interface de l'émulateur Firestore (http://localhost:4000) un
document `allowedUsers/<e-mail du faux compte en minuscules>` (contenu vide). Les données
des émulateurs sont conservées dans `.emulators-data/` (ignoré par git).

## Donner accès à quelqu'un (liste blanche)

Seuls les comptes Google listés peuvent lire ou écrire des données
(voir [ADR 0003](docs/adr/0003-liste-blanche-allowedusers.md)). Pour en ajouter un :

1. [Console Firebase](https://console.firebase.google.com/project/mathidex-5c8e4/firestore) → Firestore.
2. Collection `allowedUsers` → **Ajouter un document**.
3. ID du document : l'adresse e-mail Google, **en minuscules**. Aucun champ n'est nécessaire.

Aucun redéploiement n'est nécessaire. Les e-mails ne figurent jamais dans le dépôt.

## Déploiement

### Automatique (GitHub Actions)

Chaque push sur `main` lance la CI (lint, tests, tests des règles, build) puis déploie
Hosting et les règles Firestore. Le compte de service Firebase est stocké uniquement dans
les secrets GitHub (`FIREBASE_SERVICE_ACCOUNT_MATHIDEX_5C8E4`). C'est le compte
`github-deploy`, limité aux rôles Hosting Admin, Rules Admin, Datastore Index Admin et
Service Usage Consumer. On n'utilise pas `firebase init hosting:github`, dont le compte ne
peut pas déployer les règles Firestore.

Adresse : https://mathidex-5c8e4.web.app

### Manuel

```powershell
npm run firebase -- login
```

```powershell
npm run deploy
```

## Domaine personnalisé `mathidex.lets-code.fr`

Firebase Hosting gère gratuitement les domaines personnalisés, avec un certificat HTTPS
automatique ([ADR 0010](docs/adr/0010-domaine-personnalise.md)).

1. **Console Firebase** → Hosting → **Ajouter un domaine personnalisé** → `mathidex.lets-code.fr`.
2. **OVH** → Domaines → `lets-code.fr` → **Zone DNS** :
   - ajouter l'enregistrement **TXT** de vérification affiché par Firebase
     (sous-domaine `mathidex`) ;
   - une fois le domaine vérifié, ajouter les enregistrements **A** (ou le **CNAME**)
     indiqués par Firebase pour le sous-domaine `mathidex`. Supprimer tout ancien A/CNAME
     sur `mathidex` qui entrerait en conflit.
3. Attendre la propagation DNS et la création du certificat (de quelques minutes à 24 h).
4. **Console Firebase** → Authentication → Paramètres → **Domaines autorisés** → ajouter
   `mathidex.lets-code.fr`, sinon la connexion Google y échouera.

## Sécurité

- 🚨 **Aucune clé API, d'aucune sorte, n'est jamais versionnée**
  ([ADR 0014](docs/adr/0014-aucune-cle-api-versionnee.md)). `src/environments/firebase-config.ts`
  est généré par `npm run config:firebase` (lancé avant `start`, `build`, `test`, `lint`) à
  partir de la variable `FIREBASE_API_KEY` ou du fichier `.env` local, tous deux hors dépôt :

  ```
  FIREBASE_API_KEY=<clé web Firebase>
  ```

  Sans clé, une clé factice est utilisée : l'appli ne fonctionne alors qu'avec les émulateurs.
  En CI, la clé vient du secret GitHub `FIREBASE_API_KEY`.
- La clé web Firebase doit être restreinte dans Google Cloud (référents HTTP du site et API
  Firebase uniquement). L'accès aux données repose sur [`firestore.rules`](firestore.rules),
  testées dans [`tests/rules/`](tests/rules/).
- Aucun autre secret n'est commité : le compte de service n'existe que dans les secrets
  GitHub. Le [`.gitignore`](.gitignore) exclut les fichiers `.env` et les clés de service.
