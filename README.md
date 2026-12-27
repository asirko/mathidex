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
- **Java 25 ou plus**, uniquement pour les émulateurs Firebase : firebase-tools refuse
  déjà Java < 21 et annonce l'abandon de Java < 25 dans sa version 16. Sous Windows :
  `winget install EclipseAdoptium.Temurin.25.JDK`.
- Rien à installer en global : tous les outils (`ng`, `firebase`) sont des dépendances du
  projet, appelés via `npx` ou les scripts npm.

## Installation

```powershell
npm ci
```

Dans un **worktree** (une tâche = un worktree), préférer `npm run deps`
([ADR 0030](docs/adr/0030-node-modules-partage-worktrees.md)) : un seul `node_modules` par
version du `package-lock.json`, rangé dans `~/.cache/mathidex/deps` et relié par une jonction.
Le premier worktree d'un lockfile l'installe, les suivants sont prêts aussitôt.

- Avant de **modifier les dépendances** (`npm install …`) : `npm run deps -- --local`, pour
  ne pas écrire dans le dossier partagé ; une fois le lockfile commité,
  `npm run deps -- --remplacer`.
- `npm run deps -- --remplacer` convertit un worktree qui a déjà un vrai `node_modules`.
- **Avant de supprimer un worktree** : `npm run deps -- --delier`. Sinon, sous Windows,
  `git worktree remove --force` vide le dossier partagé (`npm run deps` le réinstalle alors).
- `npm run deps -- --nettoyer` supprime les dossiers partagés qu'aucun worktree n'utilise.

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm start` | Serveur de développement sur http://localhost:4200 (branché sur les émulateurs) |
| `npm run emulators` | Émulateurs Auth, Firestore et Hosting, sur des ports propres à cette copie du dépôt (interface sur http://localhost:4000 par défaut) |
| `npm run emulators:seed` | Comptes et données de test fictifs dans les émulateurs (à lancer quand ils tournent) |
| `npm run emulators:stop` | Arrête les émulateurs de cette copie, y compris ceux restés orphelins |
| `npm run emulators:ports` | Affiche les ports choisis pour cette copie |
| `npm test` | Tests unitaires (Vitest), puis ceux des scripts (`npm run test:scripts`) |
| `npm run test:rules` | Tests des règles Firestore (démarre l'émulateur Firestore tout seul) |
| `npm run lint` | Lint (angular-eslint) |
| `npm run build` | Build de production dans `dist/mathidex/browser` |
| `npm run deploy` | Secours seulement : build puis déploiement manuel (Hosting + règles Firestore). En temps normal, pousser `main` déploie tout seul |
| `npm run fake-camera` | Chrome dédié avec une caméra simulée (voir [Tester le scan sans tablette](#tester-le-scan-sans-tablette)) |
| `npm run firebase -- <commande>` | N'importe quelle commande Firebase CLI, ex. `npm run firebase -- login` |

### Développer en local

1. Dans un terminal : `npm run emulators`.
2. La première fois, dans un autre : `npm run emulators:seed`.
3. Puis : `npm start`.

En développement, l'app utilise les émulateurs, pas le vrai projet. La connexion Google y
est simulée : la popup de l'émulateur Auth propose les comptes fictifs créés par le seed :

| Compte | Accès |
| --- | --- |
| `proprietaire@example.com` | autorisé, `owner` de la collection « Démo » |
| `lecteur@example.com` | autorisé, `viewer` de la collection « Démo » |
| `intrus@example.com` | hors liste blanche : message « compte non autorisé » |

Sans popup, l'écran de connexion propose aussi un bouton par compte fictif, et
`/connexion?compteTest=proprietaire` (ou `lecteur`, `intrus`) connecte le compte à
l'ouverture ([ADR 0040](docs/adr/0040-connexion-de-test-emulateurs.md)). Ce bloc n'existe
que sur les émulateurs : `npm run build` échoue s'il en trouve une trace dans le build de
production. Le seed met aussi quelques cartes de 151 dans « Démo », dont des cartes spéciales.

On peut aussi créer d'autres comptes dans la popup, puis leur document
`allowedUsers/<e-mail en minuscules>` et une collection dans l'interface de l'émulateur
(http://localhost:4000, voir [Collections et membres](#collections-et-membres)). Les données
des émulateurs sont conservées dans `.emulators-data/` (ignoré par git).

#### Plusieurs copies du dépôt en même temps

Chaque copie (dossier principal, worktrees) prend ses propres ports
([ADR 0029](docs/adr/0029-ports-emulateurs-par-copie.md)) : le premier créneau libre parmi
les ports de base décalés de 0, 10, 20… jusqu'à 90 (Auth 9099, Firestore 8080, UI 4000,
Hosting 5000, ou 9109, 8090, 4010, 5010…). Le choix est retenu dans `.emulateurs.json`.
L'app et le seed le suivent : lancer les émulateurs **avant** `npm start`. Pour imposer un
créneau, ajouter `EMULATEURS_DECALAGE=20` au `.env`. `npm run test:rules` prend lui aussi
un créneau libre, et peut donc tourner à côté.

Si un terminal est fermé brutalement, l'émulateur Firestore (Java) peut rester actif.
`npm run emulators:stop` arrête les processus de cette copie (et seulement eux).
`npm run emulators` le fait aussi avant de démarrer.

### Banc d'essai avec un téléphone

Le banc d'essai OCR (menu du compte → « Banc d'essai », visible en développement ou pour le
super-admin) a un mode « Essai en direct » : on prend une carte en photo, on voit ce que
l'OCR a lu à chaque étape, on désigne la bonne carte, on ajoute un commentaire
([ADR 0033](docs/adr/0033-banc-essai-en-direct-recepteur-local.md)).

1. Sur le PC : `npm run banc` (à la place de `npm start`). Le terminal affiche l'adresse à
   ouvrir sur le téléphone ou la tablette, par exemple `http://192.168.1.31:4200/ocr-bench`.
2. Le téléphone doit être sur le même Wi-Fi ; au premier lancement, autoriser Node.js
   dans le pare-feu Windows (réseau privé).
3. « Enregistrer l'exemple » écrit la photo d'origine dans `dataset/photos/BANC-….jpg` et
   l'évaluation dans `dataset/evaluations.json`. Le mode « Vraies photos » les rejoue
   ensuite avec les autres.

Les photos sont versionnées dans le dépôt **public** : ne photographier que des cartes.
Sans `npm run banc` (production, `npm start`), rien n'est gardé : l'évaluation se copie
en JSON.

### Tester le scan sans tablette

Une caméra simulée remplace celle de la tablette : une vidéo fabriquée à partir des photos
de [`dataset/photos`](dataset/photos) est lue par Chrome à la place de la webcam
([ADR 0020](docs/adr/0020-camera-simulee-y4m-sharp.md)).

1. Dans un terminal : `npm start`.
2. Dans un autre : `npm run fake-camera`.

Le script fabrique la vidéo si besoin (une quinzaine de secondes la première fois, puis
seulement si une photo change), puis ouvre un Chrome dédié, avec un profil temporaire
supprimé à sa fermeture, sur http://localhost:4200/ocr-test. L'accès à la caméra y est
accordé d'office : cliquer sur « Démarrer la caméra », puis « Capturer ». Chaque photo
reste 3 s à l'écran et la vidéo tourne en boucle.

| Option (après `--`) | Effet |
| --- | --- |
| `--portrait` (défaut) ou `--paysage` | Caméra arrière de tablette en 1080 × 1920 ou 1920 × 1080 |
| `--secondes=5` | Durée d'affichage de chaque photo |
| `--fps=2` | Images par seconde de la vidéo (1 par défaut : la photo est fixe) |
| `--forcer` | Refaire la vidéo même si elle est à jour |
| `--url=http://localhost:4200/` | Page ouverte au démarrage |

Exemple : `npm run fake-camera -- --paysage --secondes=5`. Pour fabriquer la vidéo sans
lancer Chrome : `npm run fake-camera:video`.

Chrome (ou Chromium) est cherché aux emplacements habituels sous Windows, macOS et Linux ;
sinon, donner son chemin dans `CHROME_PATH`, par exemple en PowerShell :
`$env:CHROME_PATH = "D:\Apps\Chrome\chrome.exe"; npm run fake-camera`.

La vidéo (environ 500 Mo en 1080p) est écrite dans `tmp/fake-camera/`, ignoré par git :
elle ne quitte jamais la machine et ce dossier peut être supprimé sans risque.

## Donner accès à quelqu'un (liste blanche)

Seuls les comptes Google en liste blanche peuvent lire ou écrire des données
(voir [ADR 0003](docs/adr/0003-liste-blanche-allowedusers.md)). On n'y ajoute plus personne
à la main : **accepter une invitation** écrit soi-même son document
`allowedUsers/<e-mail en minuscules>` ([ADR 0024](docs/adr/0024-invitations-par-lien.md),
voir [Collections et membres](#collections-et-membres)).

La [console Firebase](https://console.firebase.google.com/project/mathidex-5c8e4/firestore)
ne sert plus que dans deux cas :

- **Amorcer le super-admin** (une seule fois) : créer `allowedUsers/<son e-mail en
  minuscules>` (aucun champ), puis, après sa première connexion, `admins/<son UID>`
  (aucun champ ; l'UID se lit dans **Authentication**).
- **Couper l'accès à l'app** : supprimer le document `allowedUsers/<e-mail>`. Retirer
  quelqu'un d'une collection ne suffit pas : il garde l'accès à l'app, sans plus voir la
  collection.

Aucun redéploiement n'est nécessaire. Les e-mails ne figurent jamais dans le dépôt.

## Collections et membres

Les cartes sont rangées dans des collections partagées
([ADR 0017](docs/adr/0017-collections-et-membres.md)) ; chaque membre y est `owner` (le
collectionneur, un seul), `editor` (consulte et modifie) ou `viewer` (consulte). Tout se
fait depuis l'app, par des **liens d'invitation** à usage unique, valables 7 jours, à
envoyer par n'importe quelle messagerie ([ADR 0024](docs/adr/0024-invitations-par-lien.md)).

### Créer une collection (super-admin)

1. Menu du compte → **Administration**.
2. Invitation « nouvelle collection » : saisir le nom, puis copier ou partager le lien.
3. La personne ouvre le lien, se connecte avec Google et accepte : la collection est créée
   et elle en devient `owner`. Elle entre du même coup dans la liste blanche.

La page liste les invitations en attente ; une invitation pas encore utilisée peut être
révoquée. Pour sa propre collection, le super-admin passe par **Mes collections** →
« Créer une collection pour moi » : pas de lien à ouvrir. Seul le super-admin fait naître
une collection ([ADR 0045](docs/adr/0045-gestion-des-collections.md)).

### Mes collections

Menu du compte → **Mes collections** : ouvrir une collection ; la **renommer** ou la
**supprimer** (`owner`, avec toutes ses cartes, en retapant son nom) ; la **quitter**
(`editor` ou `viewer`) ([ADR 0045](docs/adr/0045-gestion-des-collections.md)).

### Gérer les membres (propriétaire)

Menu du compte → **Membres** (visible du seul `owner` de la collection active) :

- **inviter** en éditeur ou en lecteur (même principe de lien) ; révoquer une invitation en
  attente ;
- **changer le rôle** d'un membre, éditeur ↔ lecteur, sans le réinviter
  ([ADR 0039](docs/adr/0039-changer-role-membre.md)) ;
- **retirer** un membre.

Il n'y a pas de transfert de propriété : un changement de propriétaire se fait à la main
par le super-admin ([ADR 0045](docs/adr/0045-gestion-des-collections.md)).

Les règles Firestore n'autorisent que ces écritures. Les cartes vont dans la
sous-collection `collections/<id>/cards`, écrite par l'app.

### À la main (émulateurs ou secours)

Dans l'interface de l'émulateur, ou dans la console en dernier recours, une collection est
un document `collections/<id libre>` avec `name` (string), `members` (map : clé = UID,
valeur = `owner`, `editor` ou `viewer`) et `memberNames` (map : clé = UID, valeur = nom
affiché, pour la page « Membres »). La personne doit aussi avoir son document
`allowedUsers/<e-mail en minuscules>`.

## Déploiement

### Automatique (GitHub Actions)

Chaque push sur `main` lance la CI (lint, tests, tests des règles, build) puis déploie
Hosting et les règles Firestore. Le compte de service Firebase est stocké uniquement dans
les secrets GitHub (`FIREBASE_SERVICE_ACCOUNT_MATHIDEX_5C8E4`). C'est le compte
`github-deploy`, limité aux rôles Hosting Admin, Rules Admin, Datastore Index Admin et
Service Usage Consumer. On n'utilise pas `firebase init hosting:github`, dont le compte ne
peut pas déployer les règles Firestore.

Adresse : https://mathidex-5c8e4.web.app

### Mises à jour et nouveautés

Quand une nouvelle version est déployée, l'app ouverte affiche « Nouvelle version » et se
recharge au clic sur « Mettre à jour ». Au lancement suivant, une modale liste les nouveautés
parues depuis la dernière visite ([ADR 0037](docs/adr/0037-mise-a-jour-et-nouveautes.md)).

Les nouveautés viennent des lignes `Nouveauté :` du commit `chore: fusionner …`, écrites
pour l'enfant, une par nouveauté :

```
chore: fusionner E6-09 (filtres et tris repliables de la collection)

- feat(collection): filtres et tris dans des volets repliables

Nouveauté : Tu peux filtrer ta collection par type, rareté et catégorie.
```

Une fusion qui ne touche pas le front (doc, scripts, CI, règles Firestore) produit le même
build : le service worker ne voit aucune nouvelle version, aucune modale ne s'affiche. La
version affichée (« 25/12 14:03 · abc1234 ») est celle du dernier commit qui touche le front.

### Protection de la branche `main`

`main` est protégée par deux rulesets GitHub (Settings → Rules → Rulesets) :

- **`main : historique linéaire`**, sans aucune exemption, propriétaire compris : suppression
  de `main` interdite, force-push interdit (seule l'avance rapide passe), aucun commit de
  merge. C'est le flux du projet : rebase, squash, avance rapide.
- **`main : CI obligatoire`** : le job `Lint, tests, règles, build` de
  [`ci.yml`](.github/workflows/ci.yml) doit être vert sur une PR, branche à jour avec `main`.
  Les admins du dépôt (le propriétaire) sont exemptés : le commit `chore: fusionner …` est
  créé en local et n'a donc pas encore de CI au moment du push direct de `main`. Il n'arrive
  pas pour autant en production sans contrôle : le déploiement relance la CI et ne déploie
  que si elle passe (`needs: ci`).

Pour forcer un push sur `main` (exceptionnel), désactiver temporairement le premier ruleset.
Vérifier les règles actives :

```powershell
gh api repos/asirko/mathidex/rules/branches/main
```

### Manuel (secours)

Inutile en temps normal : pousser `main` suffit. À n'utiliser que si GitHub Actions est
indisponible ; ce déploiement ne repasse pas par la CI.

```powershell
npm run firebase -- login
```

```powershell
npm run deploy
```

## Domaine personnalisé `mathidex.lets-code.fr`

Firebase Hosting gère gratuitement les domaines personnalisés, avec un certificat HTTPS
automatique ([ADR 0010](docs/adr/0010-domaine-personnalise.md)).

1. **Console Firebase** → Hosting → **Ajouter un domaine personnalisé** → `mathidex.lets-code.fr`
   (sans redirection), mode **Configuration rapide**.
2. **OVH** → Web Cloud → Noms de domaine → `lets-code.fr` → **Zone DNS** :
   - supprimer toute entrée existante (A, AAAA, TXT, CNAME) sur `mathidex` ;
   - ajouter une entrée **CNAME** : sous-domaine `mathidex`, cible `mathidex-5c8e4.web.app`.
     L'aperçu doit afficher `mathidex.lets-code.fr. IN CNAME mathidex-5c8e4.web.app.`
     (point final compris).
3. Firebase → **Valider**, puis attendre la propagation DNS (quelques minutes) et la création
   du certificat HTTPS (jusqu'à 24 h). Le domaine passe alors à « Connecté ».
   Vérification : `Resolve-DnsName mathidex.lets-code.fr -Type CNAME -Server 8.8.8.8`.
4. **Console Firebase** → Authentication (via la recherche si absent du menu) :
   - si le produit n'est pas encore activé : **Commencer** → Méthode de connexion →
     **Google** → Activer (nom public `Mathidex`, e-mail d'assistance) ; aucun autre
     fournisseur ;
   - Paramètres → **Domaines autorisés** → ajouter `mathidex.lets-code.fr`, sinon la
     connexion Google y échouera.

## Accès de Claude à Firestore (production)

Claude lit la base de production avec un compte de service en **lecture seule**, et n'écrit
qu'avec un second compte, sur accord explicite ([ADR 0027](docs/adr/0027-acces-firestore-production.md)).

### Créer les comptes et les clés (une fois, à la main)

Dans la [console Google Cloud](https://console.cloud.google.com/iam-admin/serviceaccounts?project=mathidex-5c8e4),
projet `mathidex-5c8e4`, **IAM et administration → Comptes de service** :

1. **Créer un compte de service** `claude-lecture`, rôle **Lecteur Cloud Datastore**
   (`roles/datastore.viewer`), rien d'autre.
2. Sur ce compte, **Clés → Ajouter une clé → Créer une clé → JSON**, et enregistrer le
   fichier sous `%USERPROFILE%\.mathidex\claude-lecture.json` (hors du dépôt).
3. Pour l'écriture, idem avec `claude-ecriture`, rôle **Utilisateur Cloud Datastore**
   (`roles/datastore.user`), clé dans `%USERPROFILE%\.mathidex\claude-ecriture.json`. On
   peut ne la créer qu'au moment d'en avoir besoin, et la supprimer ensuite.

Autre emplacement : variables `MATHIDEX_CLE_LECTURE` et `MATHIDEX_CLE_ECRITURE`. Couper
l'accès : supprimer la clé (ou le compte) dans la console.

### Utilisation

```powershell
npm run firestore -- lire admins/<uid>
```

```powershell
npm run firestore -- lire invitations --ou "usedBy==null" --limite 20
```

`ecrire <document> '<json>'` (fusion, `--remplacer` pour remplacer) et `supprimer <document>`
utilisent la clé d'écriture et affichent le document avant et après. Le SDK Admin ignore
`firestore.rules`. `npm run firestore` sans argument affiche l'aide.

Règles de permission de Claude Code (`.claude/settings.json`) : `lire` est autorisé,
`ecrire` et `supprimer` demandent confirmation, et les fichiers de `~/.mathidex` sont
illisibles pour Claude.

## Sécurité

- 🚨 **Aucune clé API, d'aucune sorte, n'est jamais versionnée**
  ([ADR 0014](docs/adr/0014-aucune-cle-api-versionnee.md)). `src/environments/firebase-config.ts`
  est généré par `npm run config:firebase` (lancé avant `start`, `build`, `test`, `lint`, avec le
  journal des nouveautés) à
  partir de la variable `FIREBASE_API_KEY` ou du fichier `.env` local, tous deux hors dépôt :

  ```
  FIREBASE_API_KEY=<clé web Firebase>
  ```

  Sans clé, une clé factice est utilisée : l'appli ne fonctionne alors qu'avec les émulateurs.
  En CI, la clé vient du secret GitHub `FIREBASE_API_KEY`.
- La clé web Firebase doit être restreinte dans Google Cloud (référents HTTP du site et API
  Firebase uniquement). L'accès aux données repose sur [`firestore.rules`](firestore.rules),
  testées dans [`tests/rules/`](tests/rules/).
- Aucun autre secret n'est commité : le compte de service de déploiement n'existe que dans
  les secrets GitHub, et les clés de Claude dans `~/.mathidex` sur le poste
  ([ADR 0027](docs/adr/0027-acces-firestore-production.md)). Le [`.gitignore`](.gitignore)
  exclut les fichiers `.env` et les clés de service.
