# Architecture Decision Records

Une décision par fichier, numérotée, jamais réécrite : si une décision change, on crée un
nouvel ADR qui « remplace » l'ancien et on met à jour le statut de ce dernier.

Modèle : [`template.md`](template.md).

| N° | Décision | Statut |
| --- | --- | --- |
| [0001](0001-stack-angular.md) | Angular 22 standalone, signals, sans SSR | Acceptée |
| [0002](0002-firebase-spark-sans-serveur.md) | Firebase Spark, aucun code serveur, aucune photo stockée | Acceptée |
| [0003](0003-liste-blanche-allowedusers.md) | Accès limité par une liste blanche `allowedUsers` dans Firestore | Acceptée (en partie remplacée par 0017, complétée par 0024) |
| [0004](0004-price-history-tableau.md) | `priceHistory` en tableau plafonné à 50 entrées | Acceptée (seuil de changement modifié par 0048) |
| [0005](0005-pas-d-app-check.md) | Pas d'App Check | Acceptée |
| [0006](0006-ocr-tesseract-navigateur.md) | OCR Tesseract.js dans le navigateur, fichiers servis par notre Hosting | Acceptée |
| [0007](0007-tcgdex-direct-cache-indexeddb.md) | TCGdex appelé depuis le navigateur, cache IndexedDB | Acceptée |
| [0008](0008-outillage-local.md) | Aucun outil installé en global | Acceptée |
| [0009](0009-deploiement-main-uniquement.md) | Déploiement à chaque push sur `main`, sans prévisualisation de PR | Acceptée |
| [0010](0010-domaine-personnalise.md) | Domaine `mathidex.lets-code.fr` | Acceptée |
| [0011](0011-design-arene.md) | Design « Arène » : thèmes clair et sombre, tablette et téléphone | Acceptée |
| [0012](0012-collection-partagee.md) | Collection partagée : `collectionUid` dans `allowedUsers` | Remplacée par 0017 |
| [0013](0013-detection-carte-opencv.md) | Détection et redressement de la carte avec OpenCV.js | Acceptée |
| [0014](0014-aucune-cle-api-versionnee.md) | Aucune clé API versionnée, config Firebase générée | Acceptée |
| [0015](0015-styles-smacss.md) | Styles centralisés, organisés façon SMACSS | Acceptée |
| [0016](0016-client-tcgdex-httpclient.md) | Client TCGdex maison sur `HttpClient`, sans `@tcgdex/sdk` | Acceptée |
| [0017](0017-collections-et-membres.md) | Collections partagées : membres et rôles (`owner`, `editor`, `viewer`) | Acceptée (gestion remplacée par 0024) |
| [0018](0018-index-local-des-cartes.md) | Index local des cartes TCGdex (`/cards`) pour la recherche de candidats | Acceptée |
| [0019](0019-modele-carte-collection.md) | Modèle d'une carte de la collection : états Cardmarket, prix absent, lecture défensive | Acceptée |
| [0020](0020-camera-simulee-y4m-sharp.md) | Caméra simulée : vidéo Y4M fabriquée avec `sharp` | Acceptée |
| [0021](0021-recherche-manuelle-approximative.md) | Recherche manuelle : correspondance approximative maison, sans bibliothèque | Acceptée |
| [0022](0022-prix-estime-cardmarket.md) | Prix estimé : tendance Cardmarket selon la variante, Édition 1 modifiée par 0053 | Acceptée |
| [0023](0023-id-carte-deterministe.md) | Id de carte déterministe `<tcgdexId>_<variant>`, fusion des doublons après confirmation | Remplacée par 0036 |
| [0024](0024-invitations-par-lien.md) | Invitations par lien à usage unique, super-admin `admins/{uid}`, membres gérés par le propriétaire | Acceptée |
| [0025](0025-rafraichissement-prix-client.md) | Rafraîchissement des prix estimés côté client, au plus une fois par jour | Acceptée (passage revu par 0048) |
| [0026](0026-firebase-a-la-demande.md) | Firebase chargé à la demande dans un injecteur créé au premier besoin, adaptateurs `*.firebase.ts` | Acceptée |
| [0027](0027-acces-firestore-production.md) | Accès de Claude à Firestore en production : compte de service en lecture seule, un second pour écrire sur accord | Acceptée |
| [0028](0028-photos-scans-rates-cloud-storage.md) | Photos des scans ratés dans Cloud Storage (plan Blaze), coût plafonné à 5 € par mois | Proposée |
| [0029](0029-ports-emulateurs-par-copie.md) | Ports des émulateurs propres à chaque copie du dépôt (créneaux), arrêt par PID retenus | Acceptée |
| [0030](0030-node-modules-partage-worktrees.md) | node_modules partagé entre worktrees par version du lockfile, relié par une jonction (`npm run deps`) | Acceptée |
| [0031](0031-guidage-en-direct-worker.md) | Guidage en direct : détection du contour dans un Web Worker, OpenCV chargé dans le worker | Acceptée |
| [0032](0032-versions-d-une-carte.md) | Versions d'une carte regroupées à l'affichage (un document par version), « Ajouter une version » sur la fiche | Acceptée (modèle remplacé par 0036) |
| [0033](0033-banc-essai-en-direct-recepteur-local.md) | Banc d'essai en direct : évaluation des lectures, récepteur local des photos (`npm run banc`) | Acceptée |
| [0034](0034-details-tcgdex-dans-la-carte.md) | Type, rareté et catégorie recopiés dans la carte (`details`), cartes existantes reprises par le passage quotidien | Acceptée |
| [0035](0035-tri-avec-sens-et-filtres-de-carte.md) | Tri par critère et sens ; filtres « en double » et prix sur la carte regroupée, extension sur les versions ; volet borné à la zone de contenu | Acceptée |
| [0036](0036-exemplaires-en-lignes.md) | Exemplaires en lignes : un document par ligne (version, état, quantité), id aléatoire, tableau éditable sur la fiche | Acceptée |
| [0037](0037-mise-a-jour-et-nouveautes.md) | Mise à jour annoncée par une modale, nouveautés tirées des lignes `Nouveauté :` des commits, version du service worker figée tant que le front ne change pas | Acceptée |
| [0038](0038-demarrage-rapide-et-hors-ligne.md) | Démarrage rapide et hors ligne : cache Firestore persistant vidé à la déconnexion, session et collection retenue ouvertes avant le contrôle, images TCGdex en cache | Acceptée |
| [0039](0039-changer-role-membre.md) | Le propriétaire change le rôle d'un membre (éditeur ↔ lecteur) sans le réinviter | Acceptée |
| [0040](0040-connexion-de-test-emulateurs.md) | Connexion de test par compte fictif sur les émulateurs (boutons, `?compteTest=`), absente du build de production et vérifiée après le build | Acceptée |
| [0041](0041-cartes-speciales-comptees-a-part.md) | Cartes spéciales des séries (après le total imprimé) toutes affichées et comptées à part de la progression principale | Acceptée |
| [0042](0042-saisie-prix-verifie.md) | Prix vérifié saisi par ligne : bouton du prix sous la version dans le tableau, retour au prix Cardmarket | Acceptée |
| [0043](0043-transfert-de-propriete.md) | Transfert de propriété par le propriétaire seul, en une écriture, confirmation en deux temps | Remplacée par 0045 |
| [0044](0044-badge-prix-verifie.md) | Pastille ✓ à droite du prix vérifié (bulle avec la date au toucher, orange après 3 mois) ; exemplaires en pleine largeur sur tablette, sur deux lignes sur téléphone | Acceptée |
| [0045](0045-gestion-des-collections.md) | Gestion des collections : création réservée au super-admin, transfert retiré, renommer, quitter, supprimer, écran « Mes collections » | Acceptée |
| [0046](0046-alerte-ecart-prix.md) | Alerte sur la fiche quand l'estimation Cardmarket s'écarte du prix vérifié d'au moins 50 % et 2 €, une ligne de texte sous le tableau | Acceptée |
| [0047](0047-ecran-tresor.md) | Écran « Trésor » : 4ᵉ onglet (Collection \| Scanner \| Séries · Trésor), valeur, top, variations et graphiques SVG faits maison calculés en une passe dans un Web Worker, sans lecture Firestore de plus (budget : 50 000 lignes) | Acceptée |
| [0048](0048-grosses-collections.md) | Grosses collections : écriture seulement si le prix change (5 % et 0,10 €), rotation hebdomadaire sous 1 €, écritures par lots, écoute unique, grille en défilement virtuel | Acceptée |
| [0049](0049-synchronisation-par-difference.md) | Grosses collections, suite : synchronisation par différence (`updatedAt` serveur, suppression logique, cache sans plafond, `ecouter()` inchangé), Séries indexées par extension, calculs incrémentaux, lectures TCGdex 4 par 4 | Acceptée |
| [0050](0050-etat-des-ecrans-garde.md) | Filtres, tri, recherche et défilement gardés en mémoire par collection pendant la navigation, oubliés à la fermeture de l'application | Acceptée |
| [0051](0051-pokedex.md) | Écran « Pokédex » : Pokémon retrouvés d'après le nom de la carte, liste française générée depuis PokéAPI, navigation à 5 entrées (Collection · Pokédex \| Scanner \| Séries · Trésor) | Acceptée |
| [0052](0052-exemplaires-par-version-au-scan.md) | Scan : nombre d'exemplaires saisi par version dans un tableau, écrits en un seul lot, plus de confirmation pour un doublon | Acceptée |
| [0053](0053-prix-approximatif-edition-1.md) | Prix approximatif d'une Édition 1 : cote Cardmarket × écart TCGplayer entre Édition 1 et illimitée, affiché avec « ≈ » ; lien Cardmarket à la saisie du prix | Acceptée |
| [0054](0054-manques-de-tcgdex.md) | Manques de TCGdex : toutes les versions permises (« Ma version n'est pas là »), image anglaise en secours | Acceptée |
| [0055](0055-cartes-existantes-d-un-pokemon.md) | Page d'un Pokémon : toutes ses cartes qui existent, tirées de l'index TCGdex, manquantes en gris, chiffres clés en tête | Acceptée |
| [0056](0056-cartes-incompletes.md) | Cartes sans image ou sans prix relues chaque jour ; images de pokemontcg.io en second secours, d'après une table générée | Acceptée |
