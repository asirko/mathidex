# CLAUDE.md — Mathidex

PWA Angular pour recenser une collection de cartes Pokémon **en français**, utilisée par un
enfant sur **tablette** (portrait et paysage) : photo → OCR dans le navigateur → choix de la
carte TCGdex → ajout en collection avec estimation de prix. Dépôt **public**.

## Contraintes non négociables

- **Firebase Spark (gratuit) uniquement** : Hosting, Firestore, Auth Google. **Pas** de
  Cloud Functions, **pas** de Cloud Storage. Aucune photo stockée ni envoyée.
- **Aucune installation globale** : tout en devDependencies, via `npx` ou scripts npm.
  Node 24 (`.nvmrc`). La CI utilise `npm ci`.
- 🚨 **TRÈS IMPORTANT : aucune clé API, d'aucune sorte, n'est JAMAIS versionnée.** Pas même
  la clé web Firebase. Toute clé vit hors du dépôt : `.env` local ou fichier généré, tous
  deux dans le `.gitignore`, et secrets GitHub pour la CI ([ADR 0014](docs/adr/0014-aucune-cle-api-versionnee.md)).
  Avant chaque commit, vérifier qu'aucune clé (`AIza…`, `sk-…`, jetons…) n'est indexée.
- **Aucun secret commité** de quelque nature que ce soit. Pas de données
  personnelles (e-mails…) dans le dépôt : la liste blanche est dans Firestore.
- OCR : Tesseract.js chargé à la demande, fichiers servis par notre Hosting (pas de CDN).
- Interface et textes en français.

## Conventions

- Angular 22 : composants standalone, signals, SCSS, `inject()`. Pas de Nx, pas de SSR.
- Logique métier (prétraitement d'image, parsing OCR, calculs de prix) en **fonctions
  pures testées**.
- Commits **petits, en français, au format Conventional Commits** (`feat(scan): …`).
- Récupérer les évolutions de `main` sur une branche : **toujours par un rebase**, jamais
  par un merge.
- Fusionner une feature dans `main` : **toujours en squash, en avance rapide** (un seul
  commit `chore: fusionner …` au-dessus de `main`, après rebase). Si la feature change ce que
  voit l'utilisateur, ce commit porte une ligne `Nouveauté : …` par nouveauté, écrite pour
  l'enfant : c'est elle qui alimente la modale des nouveautés ([ADR 0037](docs/adr/0037-mise-a-jour-et-nouveautes.md)).
- Toute décision structurante → nouvel ADR dans `docs/adr/`. Poser la question à
  l'utilisateur plutôt que deviner.
- Suivi : mettre à jour le statut dans le backlog et la fiche dans `docs/tasks/` au début et
  à la fin d'une tâche.

## Commandes

```
npm run deps           # dans un worktree, au lieu de npm ci : node_modules partagé (ADR 0030)
npm run deps -- --delier  # AVANT git worktree remove, qui sinon vide le node_modules partagé
npm start              # dev, branché sur les émulateurs
npm run emulators      # Auth + Firestore + Hosting, ports propres à la copie (ADR 0029)
npm run emulators:stop # arrête les émulateurs de cette copie, orphelins compris
npm test               # tests unitaires (Vitest)
npm run test:rules     # tests des règles Firestore (émulateur lancé automatiquement)
npm run lint
npm run build
npm run deploy         # SECOURS seulement, jamais dans le flux normal (voir « Déploiement »)
npm run firestore -- lire <chemin>   # Firestore en production, lecture seule (ADR 0027)
npm run banc           # banc d'essai ouvert au téléphone, photos écrites dans dataset/ (ADR 0033)
npm run pokedex        # régénère les noms français des Pokémon, à chaque génération (ADR 0051)
npm run images-secours # régénère la table des images de pokemontcg.io, pour les cartes sans image (ADR 0056)
```

## Déploiement

- 🚀 **Pousser `main` déploie la production, tout seul.** Le workflow
  [`deploy.yml`](.github/workflows/deploy.yml) relance la CI (lint, tests, règles, build) puis
  déploie Hosting **et** les règles Firestore ([ADR 0009](docs/adr/0009-deploiement-main-uniquement.md)).
- **Ne jamais dire qu'il reste à lancer `npm run deploy`** après une fusion poussée, ni le
  lancer : ce script n'est qu'un secours, si GitHub Actions est indisponible, et seulement à
  la demande de l'utilisateur.
- **Un push n'est pas un déploiement réussi.** Le déploiement ne part que si la CI de `main`
  passe (`needs: ci`). Après chaque push de `main`, suivre le run jusqu'au bout et annoncer
  « en production » seulement s'il est vert :

  ```
  gh run list --branch main --limit 1   # puis : gh run watch <id> --exit-status
  ```

  En cas d'échec, lire `gh run view <id> --log-failed` et le dire tout de suite : tant que
  ce n'est pas corrigé, plus aucune fusion n'arrive en production.
- Un test vert en local peut échouer en CI : les fichiers de tests y partagent le même
  `localStorage` et un autre ordre. Chaque spec qui écrit dans `localStorage` le vide après
  elle, et une spec qui en dépend le vide avant.

## Fichiers importants

- [`docs/README.md`](docs/README.md) — index de la documentation.
- [`docs/adr/README.md`](docs/adr/README.md) — décisions d'architecture (lire avant de modifier l'architecture).
- [`docs/project-management/backlog.md`](docs/project-management/backlog.md) — backlog, tâches et dépendances.
- [`docs/tasks/`](docs/tasks/README.md) — tâches en cours.
- [`README.md`](README.md) — installation, déploiement, liste blanche, domaine, accès de Claude à Firestore.
- [`firestore.rules`](firestore.rules) et [`tests/rules/`](tests/rules/) — sécurité des données.
- [`firebase.json`](firebase.json), [`.firebaserc`](.firebaserc) — config Firebase (projet `mathidex-5c8e4`).
- [`src/environments/`](src/environments/) — environnements ; `firebase-config.ts` y est
  **généré** par [`scripts/firebase-config.mjs`](scripts/firebase-config.mjs) (ignoré par git).
- [`src/app/app.config.ts`](src/app/app.config.ts) — providers (routeur, HTTP, service worker).
- [`src/app/core/firebase/`](src/app/core/firebase/) — Firebase chargé à la demande : jamais
  `inject(Auth|Firestore)` en root, passer par un adaptateur `*.firebase.ts`
  ([ADR 0026](docs/adr/0026-firebase-a-la-demande.md)).
- [`ngsw-config.json`](ngsw-config.json) — cache du service worker.

## Modèle de données

`admins/{uid}` : aucun champ ; super-admin, créé à la main dans la console, lisible par
lui seul ([ADR 0024](docs/adr/0024-invitations-par-lien.md)).

`allowedUsers/{e-mail en minuscules}` : liste blanche ([ADR 0003](docs/adr/0003-liste-blanche-allowedusers.md)),
jamais lisible ; `{}` (console) ou `{ invitation: <jeton> }` (écrit en acceptant une invitation).

`invitations/{jeton}` (jeton = 32 octets aléatoires en base64url, 43 caractères) : `kind`
(`collection | member`), `collectionId`, `collectionName`, `role` (`owner` pour `collection`,
`editor | viewer` pour `member`), `createdBy`, `createdByName`, `createdAt`, `expiresAt`
(≤ 7 j), `usedBy`, `usedAt` (`null` tant qu'elle n'a pas servi). Usage unique ; acceptation
en un seul `writeBatch` avec `allowedUsers` et `collections` ([ADR 0024](docs/adr/0024-invitations-par-lien.md)).

`collections/{collectionId}` : `name`, `members: { <uid>: "owner" | "editor" | "viewer" }`
([ADR 0017](docs/adr/0017-collections-et-membres.md)), `memberNames: { <uid>: nom affiché }`,
`lastInvitation` (jeton de la dernière acceptation), `prixRelusLe?` (date du dernier passage
complet des prix, [ADR 0048](docs/adr/0048-grosses-collections.md)). Créée seulement par une invitation du
super-admin, rejointe par invitation ([ADR 0024](docs/adr/0024-invitations-par-lien.md)) ; le `owner`
retire un membre, change son rôle, renomme ou supprime la collection (cartes comprises),
un `editor` ou `viewer` la quitte ; pas de transfert de propriété ([ADR 0045](docs/adr/0045-gestion-des-collections.md)).

`collections/{collectionId}/cards/{docId}` (id aléatoire, une ligne = une version, un état, une
quantité ; doublons permis, [ADR 0036](docs/adr/0036-exemplaires-en-lignes.md)) : `tcgdexId`, `setId`, `localId`, `name`, `imageUrl`,
`variant` (`normal | reverse | holo | firstEdition`), `quantity`, `condition?` (grille Cardmarket,
[ADR 0019](docs/adr/0019-modele-carte-collection.md)), `addedAt`,
`estimatedPrice { eur, source: "cardmarket", fetchedAt } | null` (`fetchedAt` : relevé qui a fixé ce prix),
`verifiedPrice? { eur, verifiedAt }`, `priceHistory: { eur, date }[]` (≤ 50, ajout si
changement d'au moins 5 % et 0,10 €), `details? { category, rarity, types }` (recopiés de TCGdex, absent = à reprendre
par le passage quotidien, [ADR 0034](docs/adr/0034-details-tcgdex-dans-la-carte.md)),
`updatedAt?` (horodatage serveur exigé par les règles à chaque création ou modification ; absent
sur les lignes jamais modifiées depuis, [ADR 0049](docs/adr/0049-synchronisation-par-difference.md)),
`deletedAt?` (suppression logique, horodatage serveur, définitive : la ligne est écartée partout,
puis effacée par le propriétaire 30 jours après ; seul le `owner` efface un document de carte).
Affichage : `verifiedPrice` prime sur `estimatedPrice`.
