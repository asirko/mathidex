# Backlog Mathidex

Chaque tâche est petite (idéalement un commit ou une PR courte). La colonne **Dépend de**
indique ce qui doit être terminé avant de commencer ; deux tâches sans dépendance entre
elles peuvent être menées **en parallèle**.

Statuts : ⬜ à faire · 🟦 en cours (fiche dans [`../tasks/`](../tasks/README.md)) · ✅ fait

Quand une tâche démarre : créer sa fiche dans `docs/tasks/` et passer son statut à 🟦.
Quand elle est finie : supprimer la fiche et passer le statut à ✅.

---

## E0 — Socle du projet

| ID | Tâche | Dépend de | Statut |
| --- | --- | --- | --- |
| E0-01 | Scaffold Angular 22 (SCSS, routing, Vitest) | — | ✅ |
| E0-02 | PWA installable (manifeste FR, service worker) | E0-01 | ✅ |
| E0-03 | Lint angular-eslint | E0-01 | ✅ |
| E0-04 | Node 24 fixé (`.nvmrc`, `engines`), fins de ligne LF | E0-01 | ✅ |
| E0-05 | Dossier `docs/` : ADR, backlog, tâches ; `CLAUDE.md` | — | ✅ |
| E0-06 | Firebase : `@angular/fire`, `firebase-tools`, `firebase.json`, `.firebaserc`, scripts npm | E0-01 | ✅ |
| E0-07 | Émulateurs Auth + Firestore + Hosting configurés | E0-06 | ✅ |
| E0-08 | Règles Firestore (liste blanche + `users/{uid}`, remplacé par `collections` en E4-05) | E0-06 | ✅ |
| E0-09 | Tests des règles sur l'émulateur (Vitest, config Node séparée) | E0-07, E0-08 | ✅ |
| E0-10 | README en français (installation, émulateurs, déploiement, domaine) | E0-06 | ✅ |
| E0-11 | Shell de l'app : layout tablette (portrait/paysage), navigation, thème | E0-01, D-02 | ✅ |
| E0-12 | Charger Firebase à la demande (routes lazy) pour respecter le budget de 500 kB → [ADR 0026](../adr/0026-firebase-a-la-demande.md) | E4-02 | ✅ |
| E0-13 | Émulateurs par copie du dépôt ([ADR 0029](../adr/0029-ports-emulateurs-par-copie.md)) : créneau de ports libre choisi au lancement, app, seed et tests des règles alignés, `npm run emulators:stop` qui arrête les orphelins | E0-07 | ✅ |
| E0-14 | Mise à jour annoncée et nouveautés ([ADR 0037](../adr/0037-mise-a-jour-et-nouveautes.md)) : modale avant de recharger, modale des nouveautés depuis la dernière visite (lignes `Nouveauté :` des commits), aucune mise à jour pour une fusion sans impact sur le front | E0-02 | ✅ |

## D — Design (dans une session/discussion séparée)

| ID | Tâche | Dépend de | Statut |
| --- | --- | --- | --- |
| D-01 | Point design : style visuel, couleurs, typographie, ergonomie tablette (enfant, gros boutons, portrait/paysage) → [ADR 0011](../adr/0011-design-arene.md) | — | ✅ |
| D-02 | Maquettes des écrans (téléphone et tablette, clair et sombre) : connexion, accueil/valeur, collection, séries, fiche carte, scan, choix des candidats, recherche manuelle | D-01 | ✅ |

> La page de test OCR (E3) est un outil de mise au point : elle n'attend pas le design.

## E1 — Dépôt GitHub et CI/CD

| ID | Tâche | Dépend de | Statut |
| --- | --- | --- | --- |
| E1-01 | Créer le dépôt public `mathidex` (`gh repo create`) et pousser `main` | E0-10 | ✅ |
| E1-02 | Workflow `ci.yml` : `npm ci`, lint, tests, tests des règles, build | E1-01, E0-09 | ✅ |
| E1-03 | Compte de service `github-deploy` en secret GitHub (rôles minimaux) | E1-01 | ✅ |
| E1-04 | Workflow de déploiement sur push `main` (Hosting + règles), après la CI | E1-02, E1-03 | ✅ |
| E1-05 | Protection de la branche `main` (CI obligatoire) | E1-02 | ✅ |
| E1-06 | Accès de Claude à Firestore en production ([ADR 0027](../adr/0027-acces-firestore-production.md)) : comptes de service `claude-lecture` (Lecteur Cloud Datastore) et `claude-ecriture` (Utilisateur Cloud Datastore), clés hors du dépôt ; script `npm run firestore` (lire, écrire sur accord) | E1-03 | ✅ |
| E1-07 | `node_modules` partagé entre worktrees par version du lockfile ([ADR 0030](../adr/0030-node-modules-partage-worktrees.md)) : script `npm run deps` (jonction, `--local`, `--nettoyer`) | E1-02 | ✅ |
| E1-08 | Connexion de test sur les émulateurs (un bouton par compte fictif, `/connexion?compteTest=`), absente du build de production et vérifiée après `npm run build` ; cartes de test dans le seed → [ADR 0040](../adr/0040-connexion-de-test-emulateurs.md) | E4-03 | ✅ |

## E2 — Domaine personnalisé (actions manuelles)

| ID | Tâche | Dépend de | Statut |
| --- | --- | --- | --- |
| E2-01 | Console Firebase : ajouter `mathidex.lets-code.fr` dans Hosting | E1-04 | ✅ |
| E2-02 | OVH : enregistrement CNAME dans la zone `lets-code.fr`, certificat HTTPS émis | E2-01 | ✅ |
| E2-03 | Console Firebase : domaine ajouté aux domaines autorisés d'Authentication | E2-01 | ✅ |

## E3 — Page de test OCR (priorité : valider l'approche sur la tablette)

| ID | Tâche | Dépend de | Statut |
| --- | --- | --- | --- |
| E3-01 | Installer Tesseract.js + core + traineddata `fra`/`eng` ; copie au build vers `/tesseract/` | E0-01 | ✅ |
| E3-02 | Cache service worker des fichiers `/tesseract/**` (groupe `lazy`) | E3-01, E0-02 | ✅ |
| E3-03 | `CameraService` : `getUserMedia` caméra arrière, gestion des refus/erreurs | E0-01 | ✅ |
| E3-04 | Composant viseur : vidéo + cadre au ratio d'une carte (63 × 88), portrait/paysage | E3-03 | ✅ |
| E3-05 | Capture d'une image et recadrage selon le cadre (zone basse, zone du nom) | E3-04 | ✅ |
| E3-06 | Prétraitement : niveaux de gris, contraste, binarisation (Otsu) — fonctions pures testées | E0-01 | ✅ |
| E3-07 | `OcrService` : import dynamique, worker réutilisé, chemins locaux, mesure du temps | E3-01 | ✅ |
| E3-08 | Parser : `NNN/TTT`, code d'extension, nom — fonctions pures + jeux de tests | E0-01 | ✅ |
| E3-09 | Page `/ocr-test` : photo → zone recadrée, texte lu, champs parsés, temps par étape | E3-05, E3-06, E3-07, E3-08 | ✅ |
| E3-10 | Import d'une photo depuis un fichier (repli sans caméra, tests sur PC) | E3-09 | ✅ |
| E3-11 | Réglages de debug sur la page (seuil, zone, langue) pour ajuster sur la tablette | E3-09 | ✅ |
| E3-13 | Banc d'essai `/ocr-bench` : 41 cartes TCGdex en « photo simulée », score numéro / code / nom | E3-09 | ✅ |
| E3-14 | Lire le code d'extension (lettres blanches dans un cartouche noir) : 0/21 au banc | E3-13 | ✅ |
| E3-15 | Numéro des vieilles cartes (bas à droite, petit et flou) : 35 % au banc | E3-13 | ✅ |
| E3-16 | Banc d'essai en direct ([ADR 0033](../adr/0033-banc-essai-en-direct-recepteur-local.md)) : lien dans le menu (super-admin ou développement), photo → bonne carte désignée → score + commentaire, enregistrement en local (`npm run banc`) dans `dataset/` | E3-13, E7-03 | ✅ |

> Pas de tablette disponible pour l'instant : la campagne de test sur tablette (ancienne E3-12)
> passe dans « Plus tard ». La mesure de référence est le banc `/ocr-bench` sur les vraies
> photos de `dataset/photos`, et le flux de scan se teste avec la caméra simulée (E7-07).

> Banc d'essai (photo simulée, 41 cartes) : au départ numéro 15/41, nom 7/41. Après réglages
> (zones resserrées, lecture en niveaux de gris sans liste blanche, lignes d'évolution
> ignorées) : numéro 21/41 (récentes 67 %, anciennes 35 %), nom exact 25/41, nom retrouvable
> dans le texte 34/41, numéro ou nom 35/41, ~1 s par carte. Le nom retrouvable suffira pour
> proposer des candidats TCGdex (E5).

> Vraies photos (`dataset/photos`, 55 photos de 19 cartes, banc en mode « Vraies photos ») :
> numéro 2/50 au départ ; détection de la carte robuste aux fonds texturés : 18/55 ; ligne du
> numéro localisée et lue seule : 31/55. Échecs restants : photos floues ou très de biais,
> mauvais contour, chiffres cerclés sur cartes brillantes (voir E7-06).

> Code d'extension (E3-14), mesuré au banc le 2026-12-24 : le cartouche noir est localisé dans
> la carte redressée (plus grande tache sombre couchée en bas à gauche), recadré sans son
> cadre, inversé, lu en trois versions (binarisation « fine » à 60 % du seuil d'Otsu, niveaux
> de gris, Otsu) avec une liste blanche de majuscules, puis le code le plus lu l'emporte.
> **Photo simulée** : code 0/21 → 17/21 (19 au plus : les 2 cartes Épée et Bouclier n'ont pas
> de cartouche ; échecs : « SCR » lu « SCA », carte illustration pleine sans cartouche
> trouvé). **Vraies photos** : code 0/55 → 16/55 (cartouche trouvé sur une trentaine de
> photos ; échecs : « DRI » lu « DR » ou « DSS », reflets, photos floues). Numéro (26/41 et
> 28/55) et nom inchangés. Candidats : photo simulée inchangés (1re 28/41, top 3 31/41, le
> numéro suffisait déjà sur les récentes) ; vraies photos 1re 34/55 → 35/55, top 3 36/55.
> Le code seul ne désigne pas une carte : il départage surtout quand le numéro est mal lu.

> Numéro des vieilles cartes (E3-15), mesuré au banc le 2026-12-24 : la ligne du numéro
> n'était cherchée qu'en bas à gauche (cartes récentes) ; sur les vieilles cartes, seule la
> zone basse entière lue en bloc donnait parfois le numéro. Elle est maintenant cherchée aussi
> en bas à droite (sous le cadre du texte d'ambiance, sans le « NIV. 12 No. 25 ») ; les lignes
> des deux côtés sont lues en alternance, en commençant à droite quand le copyright lu date
> d'avant 2011. **Photo simulée** : numéro des anciennes 6/20 → 16/20, récentes 20/21
> inchangées (numéro 26/41 → 36/41) ; code 17/21 et nom 25/41 → 26/41 inchangés à une
> lecture près ; candidats 1re 28/41 → 36/41, top 3 31/41 → 38/41 ; 4,3 → 3,8 s par carte
> (moins de relectures de la carte à l'envers). **Vraies photos** (55, toutes récentes) :
> identiques photo par photo (numéro 28/55, code 16/55, 1re 35/55, top 3 36/55) ; temps
> 8,7 → 9,7 s par photo, dans le bruit de la machine partagée (5,9 s sur un autre passage),
> un peu plus de lectures quand aucun numéro n'est trouvé. Échecs restants : image TCGdex
> elle-même floue (base3-5), chiffres à empattements lus comme des lettres (« 9/111 »),
> dresseur de base1 mal recadré. Pistes écartées, sans gain mesuré : relecture en chiffres
> seuls (liste blanche `0-9/`, invente des chiffres : « 15/002 »), relecture binarisée à
> 60 % du seuil d'Otsu (+1 juste, +1 faux selon le tirage). Pas de vieille carte parmi les
> vraies photos : à compléter quand le dataset en aura.

> Banc d'essai en direct (E3-16, [ADR 0033](../adr/0033-banc-essai-en-direct-recepteur-local.md)) :
> `npm run banc` ouvre le banc au téléphone sur le Wi-Fi ; chaque exemple enregistré ajoute
> la photo à `dataset/photos/BANC-….jpg` et son évaluation (bonne carte, lu, score,
> commentaire) à `dataset/evaluations.json`, rejoués par le mode « Vraies photos ».
> Vérifié sur PC le 2026-12-24 ; reste à l'essayer depuis un téléphone (pare-feu Windows).

> En parallèle dès le début : E3-01, E3-03, E3-06, E3-08 n'ont aucune dépendance entre elles.

## E4 — Authentification

| ID | Tâche | Dépend de | Statut |
| --- | --- | --- | --- |
| E4-01 | `AuthService` (signals) : connexion Google, déconnexion, utilisateur courant | E0-06 | ✅ |
| E4-02 | Page de connexion + garde de route | E4-01, E0-11 | ✅ |
| E4-03 | Message clair « compte non autorisé » si l'e-mail n'est pas en liste blanche | E4-02, E0-08 | ✅ |
| E4-04 | Amorçage du super-admin (manuel, console) : créer `allowedUsers/{ton e-mail}` et `admins/{ton uid}` ([ADR 0024](../adr/0024-invitations-par-lien.md)) | E4-07 | ✅ |
| E4-05 | Collections partagées ([ADR 0017](../adr/0017-collections-et-membres.md)) : règles `collections/{id}` et `cards` selon le rôle (`owner`, `editor`, `viewer`), requête « mes collections », tests des règles | E0-09 | ✅ |
| E4-06 | Collection active ([ADR 0017](../adr/0017-collections-et-membres.md)) : choix à la connexion (la sienne, sinon la seule, sinon écran de choix), changement depuis l'en-tête, bandeau « Tu modifies / Tu regardes la collection de Mathis », boutons masqués pour un lecteur | E4-01, E4-05, E4-02 | ✅ |
| E4-07 | Règles des invitations ([ADR 0024](../adr/0024-invitations-par-lien.md)) : `admins`, `invitations` (création, acceptation à usage unique, révocation), acceptation atomique (`allowedUsers` + `collections`), retrait d'un membre par le `owner` ; tests des règles pour tous les cas de refus ; modèle de données du CLAUDE.md | E4-05 | ✅ |
| E4-08 | `InvitationService` : créer (jeton aléatoire, expiration 7 j), lire, accepter en un `writeBatch`, révoquer, lister les siennes ; construction du lien et validité en fonctions pures testées | E4-07 | ✅ |
| E4-09 | Page `/invitation/:jeton`, ouverte à un compte connecté hors liste blanche : résumé, « Accepter », erreurs (expirée, déjà utilisée, déjà membre), puis ouverture de la collection rejointe | E4-08, E4-02, E4-06 | ✅ |
| E4-10 | Page super-admin (garde sur `admins/{uid}`) : invitation « nouvelle collection » (nom), lien à copier ou partager, invitations en attente, révocation | E4-08 | ✅ |
| E4-11 | Page « Membres » du propriétaire : membres et rôles, inviter en éditeur ou lecteur, invitations en attente, révocation, retrait d'un membre | E4-08, E4-06 | ✅ |
| E4-12 | Créer la collection de Mathis et inviter ses proches depuis l'app (manuel) ; mettre à jour le README (liste blanche, collections et membres) | E4-04, E4-09, E4-10, E4-11 | ✅ |
| E4-13 | Collection du super-admin ([ADR 0045](../adr/0045-gestion-des-collections.md)) : « Créer une collection pour moi » sur l'écran « Mes collections » (crée l'invitation « nouvelle collection » et l'accepte aussitôt, le super-admin en devient `owner`) ; test des règles « le super-admin accepte sa propre invitation » | E4-09, E4-10 | ✅ |
| E4-14 | Transfert de propriété ([ADR 0043](../adr/0043-transfert-de-propriete.md)) : livré puis **retiré**, pour que seul le super-admin fasse naître des collections ([ADR 0045](../adr/0045-gestion-des-collections.md)) | E4-11 | ✅ |
| E4-15 | Changer le rôle d'un membre (éditeur ↔ lecteur) sans le réinviter ([ADR 0039](../adr/0039-changer-role-membre.md)) : règle `changesOneRole` et tests des règles, `MembresService.changerRole`, choix du rôle dans la page « Membres » | E4-11 | ✅ |
| E4-16 | Renommer une collection ([ADR 0045](../adr/0045-gestion-des-collections.md)) : règle `renames` (owner, `name` seul) et tests des règles, action dans « Mes collections » | E4-19 | ✅ |
| E4-17 | Quitter une collection ([ADR 0045](../adr/0045-gestion-des-collections.md)) : règle `leaves` (editor ou viewer, sa propre entrée seule) et tests des règles, action dans « Mes collections » | E4-19 | ✅ |
| E4-18 | Supprimer une collection ([ADR 0045](../adr/0045-gestion-des-collections.md)) : `allow delete` pour le owner, cartes et invitations en attente effacées par lots, confirmation en retapant le nom | E4-19 | ✅ |
| E4-19 | Écran « Mes collections » ([ADR 0045](../adr/0045-gestion-des-collections.md)) : `/collections` devient un écran de gestion, ouvert depuis le menu du compte même avec une seule collection | E4-06 | ✅ |

> En parallèle après E4-08 : E4-09, E4-10 et E4-11. E4-13, E4-16, E4-17 et E4-18 se font sur l'écran de E4-19.

## E5 — Données TCGdex

| ID | Tâche | Dépend de | Statut |
| --- | --- | --- | --- |
| E5-01 | Évaluer `@tcgdex/sdk` (taille, cache) vs `HttpClient` ; ADR si on écarte le SDK | E0-01 | ✅ |
| E5-02 | Cache IndexedDB générique (clé, TTL) — testé | E0-01 | ✅ |
| E5-03 | `TcgdexService` : extensions, cartes d'une extension, carte par id (langue `fr`) | E5-01, E5-02 | ✅ |
| E5-04 | Recherche de candidats : code d'extension + numéro (cartes récentes) | E5-03, E3-08 | ✅ |
| E5-05 | Recherche de candidats : nom + numéro + total (cartes sans code), comparaison sans accents (l'OCR lit « Salameche ») | E5-03, E3-08 | ✅ |
| E5-06 | Classement et limitation à 3 candidats (score) | E5-04, E5-05 | ✅ |

> Candidats TCGdex (E5-04 à E5-06, [ADR 0018](../adr/0018-index-local-des-cartes.md)), mesurés
> au banc le 2026-12-23. **Photo simulée, 41 cartes** : bonne carte 1re 28/41 (68 %), dans les
> 3 candidats 31/41 (76 %), à comparer au « numéro ou nom lu » de 35/41 (37/41 depuis que le
> copyright « ©1995, 96, 98 » n'est plus lu comme un numéro). Récentes : 20/21 1re ;
> anciennes : 8/20 1re, 11/20 dans les 3. **Vraies photos, 55** : 1re 34/55 (62 %), dans les 3
> 36/55 (65 %), pour un « numéro ou nom lu » de 34/55 ; quand le numéro est lu (28/55), la
> bonne carte est 1re 27 fois sur 28. Échecs restants : rien d'exploitable lu (9 photos sans
> candidat), nom seul d'un Pokémon imprimé dans des dizaines d'extensions (« Balbuto »,
> « Dracaufeu » sans numéro), code d'extension jamais lu (lu depuis E3-14 : voir E3).

## E6 — Collection

| ID | Tâche | Dépend de | Statut |
| --- | --- | --- | --- |
| E6-01 | Modèle TypeScript `CollectionCard` (variant, prix, historique) → [ADR 0019](../adr/0019-modele-carte-collection.md) | E0-01 | ✅ |
| E6-02 | `CollectionRepository` Firestore sur `collections/{id}/cards` de la collection active : lister, ajouter, incrémenter la quantité, supprimer | E6-01, E4-06 | ✅ |
| E6-03 | Fusion des doublons : même `tcgdexId` + `variant` → quantité +1 | E6-02 | ✅ |
| E6-04 | Page collection : grille d'images, tri, recherche, total estimé | E6-02, E0-11 | ✅ |
| E6-05 | Fiche carte : quantité, état, variante, suppression | E6-04 | ✅ |
| E6-06 | Démarrage rapide et hors ligne : cache Firestore persistant (vidé à la déconnexion), session et collection retenue ouvertes sans attendre le serveur (contrôle d'accès en arrière-plan, une seule lecture), images TCGdex en cache du service worker → [ADR 0038](../adr/0038-demarrage-rapide-et-hors-ligne.md) | E6-02 | ✅ |
| E6-07 | Vue « séries » : progression par bloc et par série, cartes manquantes (listes TCGdex) | E6-04, E5-03 | ✅ |
| E6-08 | Plusieurs versions d'une carte : vignette regroupée, quantité par version, « Ajouter une version » sur la fiche → [ADR 0032](../adr/0032-versions-d-une-carte.md) | E6-05 | ✅ |
| E6-09 | Filtres (type, variante, rareté) et tris en blocs repliables sur la page collection ; type, rareté et catégorie recopiés dans la carte, cartes existantes reprises → [ADR 0034](../adr/0034-details-tcgdex-dans-la-carte.md) | E6-04, E8-03 | ✅ |
| E6-10 | Barre recherche + filtres + tri sur une ligne, filtres actifs en puces ; volet borné à la zone de contenu ; tri par critère et sens (prix, date, nom, quantité) ; filtres extension, doubles, plage de prix → [ADR 0037](../adr/0035-tri-avec-sens-et-filtres-de-carte.md) | E6-09 | ✅ |
| E6-11 | Exemplaires en tableau sur la fiche (version, état, quantité éditables, corbeille, « Ajouter une version ») ; un document par ligne, id aléatoire, doublons permis → [ADR 0036](../adr/0036-exemplaires-en-lignes.md) | E6-08 | ✅ |
| E6-12 | Cartes spéciales des séries (numérotées après le total imprimé) toutes affichées, manquantes comprises, et comptées à part : compteur et barre dorée, mention dans la liste → [ADR 0041](../adr/0041-cartes-speciales-comptees-a-part.md) | E6-07 | ✅ |
| E6-13 | Retrouver chaque écran comme on l'a quitté : recherche, filtres, tri, découpage et défilement gardés pendant la navigation → [ADR 0050](../adr/0050-etat-des-ecrans-garde.md) | E6-10, E9-05 | ✅ |
| E6-14 | Filtre par extension : champ avec suggestions au fil de la frappe (nom ou code, sans accents), extensions choisies en puces à enlever → [ADR 0035](../adr/0035-tri-avec-sens-et-filtres-de-carte.md) | E6-10 | ✅ |

## E7 — Flux de scan complet

| ID | Tâche | Dépend de | Statut |
| --- | --- | --- | --- |
| E7-01 | Écran de scan plein écran, sans navigation (réutilise viseur, OCR et parser de E3) ; bouton « Fermer » bien visible et grand pour sortir | E3-09 | ✅ |
| E7-06 | Guidage en direct : contour de la carte détecté sur le flux (images réduites, quelques fois par seconde), consignes « rapproche-toi », « mets-toi plus de face », « ne bouge plus », déclenchement automatique quand le contour est stable, net et assez grand ; vérifier la fluidité dans Chrome avec le processeur ralenti (×4 à ×6), en attendant une tablette → [ADR 0031](../adr/0031-guidage-en-direct-worker.md) | E7-01 | ✅ |
| E7-07 | Caméra simulée pour tester le scan sans appareil : vidéo fabriquée à partir de `dataset/photos` et lue par Chrome à la place de la caméra (`--use-fake-device-for-media-stream`, `--use-file-for-fake-video-capture`), script npm pour la générer et lancer le navigateur ; aucune photo envoyée ni stockée hors du dépôt | E3-03 | ✅ |
| E7-02 | Écran de choix : 1 à 3 candidats avec images TCGdex | E7-01, E5-06 | ✅ |
| E7-03 | Repli « recherche manuelle » (extension + numéro, ou nom) : nom avec autocomplétion, tolérant aux accents, à la casse et aux fautes, sur l'index local en cache (ADR 0018), sans appel réseau de plus | E5-03 | ✅ |
| E7-04 | Choix de la variante + case « Édition 1 » | E7-02 | ✅ |
| E7-05 | Ajout à la collection et retour au scan (enchaînement rapide) | E7-04, E6-03 | ✅ |
| E7-08 | Saisie en chaîne : nombre d'exemplaires par version dans un tableau (« Déjà », compteurs), ajoutés en une seule écriture, sans question pour un doublon → [ADR 0052](../adr/0052-exemplaires-par-version-au-scan.md) | E7-05, E6-11 | ✅ |
| E7-09 | Manques de TCGdex : toutes les versions proposables au scan et sur la fiche, image anglaise en secours, lignes existantes complétées par le passage des prix → [ADR 0054](../adr/0054-manques-de-tcgdex.md) | E7-04, E6-11 | ✅ |
| E7-10 | Recherche manuelle enchaînée : retour à la recherche après un ajout, champs gardés avec une croix pour les vider, capsule de la page Collection → [ADR 0050](../adr/0050-etat-des-ecrans-garde.md) | E7-03, E7-08, E6-13 | ✅ |
| E7-11 | Cartes sans image ou sans prix relues chaque jour, images de pokemontcg.io en second secours (`npm run images-secours`) → [ADR 0056](../adr/0056-cartes-incompletes.md) | E7-09, E8-08 | ✅ |

> Guidage en direct (E7-06), mesuré le 2026-12-24 avec la caméra simulée (portrait
> 1080 × 1920) dans Chrome, sur PC. Contour cherché dans un worker sur des images de 360 px
> au plus grand côté, au plus 4 analyses par seconde, une à la fois. **Sans ralentissement** :
> ~3,9 analyses/s, ~115 ms par analyse (médiane, dans le worker), affichage à 60 images/s,
> aucune tâche longue en visée. **Ralenti ×4 et ×6** (DevTools) : mêmes chiffres, car le
> ralentissement ne touche pas les workers ; le fil principal reste à 60 images/s sans
> tâche longue. **Worker ralenti ×6 à la main** (attente active, en plus du ×6) : ~1,4
> analyse/s, ~700 ms par analyse, toujours 60 images/s ; la capture part 1,5 à 2 s après
> que la carte est immobile, une carte toutes les 7 à 14 s avec la lecture OCR ralentie.
> Sur les 55 photos de `dataset/photos`, le contour est trouvé sur 54 à 360 px (47 à
> 800 px dans le même cadre réduit), souvent plus juste qu'à 800 px ; une vingtaine sont
> jugées « de biais » (côtés opposés < 82 %). Raté connu : sur une carte couchée
> (« Usine de la Team Rocket »), le contour suit l'illustration ; la lecture refait sa
> propre détection sur la photo et n'en dépend pas. Pour mesurer :
> `performance.getEntriesByName('guidage:analyse')` dans la console (durée aller-retour,
> `detail.worker` = temps dans le worker).

## E8 — Prix

| ID | Tâche | Dépend de | Statut |
| --- | --- | --- | --- |
| E8-01 | Lecture du prix Cardmarket TCGdex selon la variante → `estimatedPrice` | E5-03, E6-01 | ✅ |
| E8-02 | Historique : ajout si le prix change, plafond 50 — fonction pure testée | E6-01 | ✅ |
| E8-03 | Rafraîchissement des estimations (à l'ouverture, au plus une fois par jour) | E8-01, E8-02, E6-02 | ✅ |
| E8-04 | Saisie manuelle du `verifiedPrice` | E6-05 | ✅ |
| E8-05 | Règle d'affichage : prix vérifié prioritaire, sinon estimation | E8-01, E8-04 | ✅ |
| E8-06 | Badge « prix vérifié » : date en tooltip, orange au-delà de 3 mois | E8-05 | ✅ |
| E8-07 | Alerte si l'estimation s'écarte fortement du prix vérifié (seuil à définir) | E8-05 | ✅ |
| E8-08 | Prix approximatif des Éditions 1 (« ≈ ») d'après l'écart TCGplayer, et lien vers leur page Cardmarket à la saisie du prix → [ADR 0053](../adr/0053-prix-approximatif-edition-1.md) | E8-01, E8-04 | ✅ |

## E9 — Trésor (statistiques de prix)

Écran « Trésor » : valeur de la collection, cartes les plus précieuses, variations et
graphiques ([ADR 0047](../adr/0047-ecran-tresor.md)).

| ID | Tâche | Dépend de | Statut |
| --- | --- | --- | --- |
| E9-01 | Calculs du Trésor en fonctions pures testées, en **une seule passe** sur les lignes : valeur totale, exemplaires sans prix, prix moyen, tops bornés (podium, top 10, hausses et baisses), tranches de prix, répartitions (rareté, type, série, mois d'ajout, 8 barres au plus), variations sur 7 et 30 jours (dichotomie dans `priceHistory`), courbe hebdomadaire par tableau de différences | E8-05 | ✅ |
| E9-02 | Calcul du Trésor dans un Web Worker : envoi des seuls champs utiles, résultat gardé par collection et version de la liste, relance après 500 ms de pause, seul le dernier calcul affiché ; banc `npm run banc:tresor` (50 000 lignes, budget 150 ms sur la tablette) | E9-01 | ✅ |
| E9-03 | Écran `/tresor` et 4ᵉ entrée de navigation (Collection \| Scanner \| Séries · Trésor, colonne en paysage) ; blocs « Résumé » et « Les plus précieuses » (podium, part du top 10) ; écran vide sans carte | E9-02 | ✅ |
| E9-04 | Composants SVG faits maison : courbe, barres verticales, barres horizontales ; géométrie en fonctions pures testées, thème clair et sombre, `role="img"` et libellé des valeurs | — | ✅ |
| E9-05 | Bloc « Graphiques » : courbe du trésor, tranches de prix, « Valeur par… » avec ses puces ; deux colonnes en tablette paysage ; message tant que l'historique est trop court | E9-03, E9-04 | ✅ |
| E9-06 | Bloc « Ce qui bouge cette semaine » : 3 plus fortes hausses et baisses, flèche et couleur, touché → fiche | E9-03 | ✅ |
| E9-07 | Page « Top 10 » ouverte depuis « Voir le top 10 » | E9-03 | ✅ |
| E9-08 | Raccourcis : total de l'écran Collection → Trésor ; valeur d'une série → Trésor, répartition par série | E9-05 | ✅ |
| E9-09 | Courbe de l'historique de prix sur la fiche d'une carte | E9-04 | ✅ |

## E10 — Grosses collections

Plusieurs dizaines de milliers de cartes, de l'ordre de 5 000 à 15 000 lignes
([ADR 0048](../adr/0048-grosses-collections.md), mesures dans [`perf/README.md`](../../perf/README.md)).
Le Trésor (E9) tient seul son budget de performances ([ADR 0047](../adr/0047-ecran-tresor.md)).

| ID | Tâche | Dépend de | Statut |
| --- | --- | --- | --- |
| E10-01 | Une seule écoute par collection, partagée par les écrans ; la fiche ne regroupe que ses lignes ; une liste vide non confirmée par le serveur n'affiche pas « Aucune carte pour l'instant » | — | ✅ |
| E10-02 | Passage des prix par lots (`writeBatch` de 50 lignes) et une seule lecture TCGdex par version | — | ✅ |
| E10-03 | N'écrire que si le prix change d'au moins 5 % et 0,10 € (même règle pour `priceHistory`) ; fiche « inchangé depuis le … » — fonctions pures testées | E10-02 | ✅ |
| E10-04 | Champ `prixRelusLe` de la collection à la place de la date de chaque ligne ; règle `marquePrixRelus` et tests de règles | E10-03 | ✅ |
| E10-05 | Rotation : versions à moins de 1 € ou sans prix relues une fois par semaine (hachage modulo 7) ; lignes sans `details` toujours relues | E10-04 | ✅ |
| E10-06 | Plafond de 5 000 écritures par jour et par appareil, passage non retenu au-delà | E10-02 | ✅ |
| E10-07 | Grille Collection en défilement virtuel : rangées selon le nombre de colonnes (portrait, paysage, téléphone), retour à la position après la fiche | — | ✅ |
| E10-08 | Retirer `Math.max(...prix)` de l'écran Collection ; la taille du cache Firestore est décidée par l'ADR 0049 (`CACHE_SIZE_UNLIMITED`, posée par E11-09) | — | ✅ |
| E10-09 | Relancer le banc de volumétrie et noter les résultats ; objectif tablette ×4 à 9 000 lignes : grille visible en moins de 3 s, aucune tâche de plus de 200 ms pendant le passage ; mesuré : grille en 6 s, plus longue tâche du passage 0,58 s, objectifs non atteints (reste dans le SDK Firestore, voir perf/README.md) | E10-01 à E10-08 | ✅ |

## E11 — Grosses collections, suite

Lectures à l'ouverture (synchronisation par différence), écran Séries, calculs
incrémentaux, passage des prix en parallèle
([ADR 0049](../adr/0049-synchronisation-par-difference.md)). `ecouter()` émet
toujours la liste complète, sans les lignes supprimées.

| ID | Tâche | Dépend de | Statut |
| --- | --- | --- | --- |
| E11-01 | Séries : lignes rangées une fois par extension (`Map<setId, lignes>`) avant `vueBlocs` et `detailExtension` ; mesure ajoutée à `npm run perf` | — | ✅ |
| E11-02 | Cartes tenues dans une `Map` par le repository, mises à jour par `docChanges()` (seules les lignes changées reconverties), liste complète émise | E10-01 | ✅ |
| E11-03 | Collection : un seul regroupement par liste, clé de tri par nom précalculée, recherche différée de 150 ms | E10-07 | ✅ |
| E11-04 | Passage des prix : fiches TCGdex lues 4 à la fois | E10-02 | ✅ |
| E11-05 | Cache TCGdex : `purgeExpired` au démarrage, en arrière-plan | — | ✅ |
| E11-06 | Mesurer sur une semaine de relevés TCGdex (hors dépôt) la part des versions dont le prix franchit 5 % et 0,10 € ; noter le résultat dans `perf/README.md` | — | ⬜ |
| E11-07 | `updatedAt` (horodatage serveur) sur chaque écriture de ligne, lots compris ; règles Firestore (`== request.time`) et tests ; mise en ligne avec la modale de mise à jour | E10-02 | ✅ |
| E11-08 | Suppression logique (`deletedAt`) : lignes écartées de la liste, de `chercher`, de la fiche, des Séries et du Trésor ; suppression définitive après 30 jours, par lots, par le propriétaire ; règles et tests | E11-07 | ✅ |
| E11-09 | Synchronisation par différence : cache local puis écoute `updatedAt > repère − 5 min`, repère par appareil posé après une lecture complète, relecture complète s'il manque ou date de plus de 30 jours ; cache `CACHE_SIZE_UNLIMITED` ; lectures facturées d'une ouverture comptées sur l'émulateur avant et après | E11-02, E11-08 | ✅ |

## E12 — Pokédex

Tous les Pokémon dans l'ordre national, avec les cartes de la collection
([ADR 0051](../adr/0051-pokedex.md)).

| ID | Tâche | Dépend de | Statut |
| --- | --- | --- | --- |
| E12-01 | Liste française générée (`npm run pokedex`) et rapprochement carte → Pokémon par le nom, fonctions pures testées | — | ✅ |
| E12-02 | Écran Pokédex : grille, « ? », progression, filtres ; 5ᵉ entrée de navigation | E12-01 | ✅ |
| E12-03 | Page d'un Pokémon : ses cartes par série, avec leurs versions | E12-02 | ✅ |
| E12-04 | Page d'un Pokémon : toutes les cartes qui existent, manquantes comprises, en grille ; filtres et chiffres clés ([ADR 0055](../adr/0055-cartes-existantes-d-un-pokemon.md)) | E12-03 | ✅ |

## Plus tard (non planifié)

- Synchronisation par différence à l'ouverture (champ `majLe`, seules les lignes changées
  relues) si les lectures Firestore deviennent le goulot des grosses collections
  ([ADR 0048](../adr/0048-grosses-collections.md), « Reporté »).
- Suppression d'une collection de plus de 20 000 lignes étalée sur plusieurs jours (quota
  d'écritures).

- Détection automatique du tampon « Édition 1 » par comparaison d'image.
- Campagne de test sur tablette (ancienne E3-12) : 20 cartes récentes + 20 cartes 1re
  génération, résultats notés ; vérifier aussi la fluidité du guidage en direct (E7-06).
- Photos des scans ratés dans Cloud Storage pour améliorer l'OCR
  ([ADR 0028](../adr/0028-photos-scans-rates-cloud-storage.md), proposée) : passage en Blaze,
  carte redressée + `scanEchecs/{id}`, quota mensuel imposé par les règles, cycle de vie
  12 mois, budget 5 € avec alertes, interrupteur `config/scansRates`. À valider avant de
  planifier.
