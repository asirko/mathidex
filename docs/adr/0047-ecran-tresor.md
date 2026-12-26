# 0047 — Écran « Trésor » : statistiques de prix et graphiques

- **Statut** : Acceptée
- **Date** : 2026-12-26
- **Complète** : [0019](0019-modele-carte-collection.md) (prix d'une carte) et
  [0041](0041-cartes-speciales-comptees-a-part.md) (vue par série)

## Contexte

La vue par série montre bien la progression d'une collection, mais rien ne dit ce qu'elle
vaut ni comment sa valeur évolue. Chaque exemplaire porte pourtant de quoi le faire : prix
estimé (Cardmarket via TCGdex, rafraîchi une fois par jour), prix vérifié éventuel,
`priceHistory` (≤ 50 points, un point à chaque changement), quantité, date d'ajout, série et
`details` (rareté, type, catégorie, [ADR 0034](0034-details-tcgdex-dans-la-carte.md)).

Contraintes : plan Spark sans Cloud Functions, donc tout se calcule dans le navigateur à
partir des cartes déjà chargées. L'app tourne sur tablette et s'adresse d'abord à un enfant.
L'historique ne commence qu'au jour où une carte entre dans la collection.

Maquettes validées le 2026-12-26 : un écran en blocs, du plus simple (un gros chiffre) au
plus détaillé (graphiques), et trois variantes de barre de navigation.

## Décision

### Accès

- Nouvel écran **« Trésor »**, route `/tresor`, sous la même garde que Collection et Séries
  (collection active). Il est ouvert à tous les rôles : il ne fait que lire.
- **4ᵉ entrée de la barre de navigation**, variante B : **Collection | Scanner | Séries ·
  Trésor**. Le bouton Scanner reste au centre (la grille `1fr auto 1fr` est conservée,
  Séries et Trésor partagent la cellule de droite). Pour un lecteur, la place du Scanner
  reste vide, comme aujourd'hui. En tablette paysage, la colonne de gauche garde le Scanner
  en haut, puis Collection, Séries, Trésor.
- **Raccourcis** : toucher le total en haut de l'écran Collection ouvre le Trésor ; toucher
  la valeur d'une série dans l'écran Séries ouvre le Trésor avec la répartition par série.

### Contenu, de haut en bas

1. **Résumé** : valeur totale (gros chiffre en or), variation sur 30 jours (« +18,40 € ce
   mois-ci », ajouts compris), nombre de cartes et d'exemplaires, prix moyen d'un
   exemplaire.
2. **Les plus précieuses** : podium des 3 versions les plus chères (prix unitaire), avec leur
   image ; toucher une carte ouvre sa fiche. Dessous, la part du top 10 dans la valeur
   totale (jauge) et « Voir le top 10 ».
3. **Ce qui bouge cette semaine** : les plus fortes hausses et baisses de prix unitaire sur
   7 jours (3 au plus de chaque), en vert et en rouge avec une flèche, jamais la couleur
   seule.
4. **Graphiques** :
   - **Le trésor dans le temps** : courbe de la valeur totale, un point par semaine, sur
     12 mois au plus ;
   - **Combien valent tes cartes** : exemplaires par tranche de prix (< 1 €, 1 à 5 €, 5 à
     20 €, ≥ 20 €) ;
   - **Valeur par…** : barres horizontales, avec des puces pour choisir le découpage :
     rareté (couleurs de rareté de l'app), type, série, mois d'ajout. Au plus 8 barres :
     au-delà, le reste est regroupé dans « Autres ».

En tablette paysage, les blocs passent sur deux colonnes : résumé et cartes à gauche,
graphiques à droite.

### Règles de calcul (fonctions pures testées)

- **Prix d'un exemplaire** : celui de l'affichage, le prix vérifié primant sur l'estimation
  (`prixAffiche`, E8-05). La valeur d'une ligne est ce prix × `quantity`.
- **Sans prix** (pas d'estimation ni de prix vérifié, Édition 1 par exemple) : l'exemplaire
  compte dans le nombre de cartes, pas dans les statistiques de prix. L'écran l'indique
  (« 4 cartes sans prix »).
- **Courbe reconstruite** : la valeur à une date est la somme, pour chaque ligne déjà ajoutée
  (`addedAt` ≤ date), du dernier point de `priceHistory` à cette date (le premier point s'il
  n'y en a pas encore), multiplié par la quantité actuelle. Le prix vérifié, qui n'a pas
  d'historique, compte à partir de `verifiedAt`.
- **Variations** (30 jours pour le résumé, 7 jours pour « Ce qui bouge ») : différence entre
  le prix actuel et le prix reconstruit à la date de départ, pour les lignes qui existaient
  déjà à cette date. On ne stocke aucune donnée de plus : pas de moyennes Cardmarket sur 7
  ou 30 jours dans la carte.
- **Type** : le premier type de la carte ; une carte sans type (Dresseur, Énergie) est
  rangée sous sa catégorie.

### Performances : prévoir plusieurs dizaines de milliers de lignes

L'écran doit rester fluide sur tablette avec une collection de **50 000 lignes** (chiffre de
référence pour les mesures), soit jusqu'à 2,5 millions de points d'historique.

- **Aucune lecture Firestore de plus** : le Trésor reprend la liste des cartes déjà écoutée
  pour la collection active ; il n'a ni requête ni écouteur à lui.
- **Une seule passe sur les lignes** produit tous les agrégats de l'écran (totaux,
  tranches, répartitions, variations, courbe) : un bloc ne reparcourt jamais la collection.
  - **Tops** (podium, top 10, « Ce qui bouge ») : sélection bornée aux N meilleurs pendant
    la passe, sans trier toute la collection.
  - **Prix à une date** : recherche dichotomique dans `priceHistory`, qui est trié.
  - **Courbe** : chaque segment de l'historique d'une ligne (un prix entre deux points)
    ajoute sa valeur au début de son intervalle de semaines et la retire à la fin, dans un
    tableau de différences ; un cumul final donne les 52 points. Coût proportionnel au
    nombre de points d'historique, jamais à « lignes × semaines ».
- **Calcul dans un Web Worker**, comme le guidage du scan : le fil de l'interface ne fige
  jamais. L'app ne lui envoie que les champs utiles, et il renvoie les agrégats, petits (au
  plus 52 points, 8 barres, 10 cartes). *Précisé par E9-02* : copier 50 000 objets vers le
  worker prenait 1,4 s sur le fil de l'interface (clonage structuré). L'entrée part donc **en
  colonnes** : les nombres dans des tableaux typés transférés sans copie, chaque champ texte
  en une seule chaîne, et le worker passe au calcul des vues sur ces colonnes. La conversion
  des cartes en colonnes **rend la main à l'interface toutes les 1 000 lignes**.
- **Pas de recalcul inutile** : le calcul ne démarre qu'à l'ouverture de l'écran (route
  chargée à la demande). Son résultat est gardé pour la collection et la version de la
  liste de cartes ; une nouvelle liste (par exemple pendant le passage quotidien des prix,
  qui modifie beaucoup de cartes d'affilée) relance un calcul après une pause de 500 ms au
  plus, et seul le dernier calcul lancé est affiché.
- **Affichage léger** : l'écran ne dessine jamais une carte par ligne. Les graphiques ont
  au plus 52 points ou 8 barres, et les images (13 au plus) se chargent à la demande.
- **Mesure** : un banc (`npm run banc:tresor`) génère 50 000 lignes avec un historique
  plein et mesure le calcul sur le PC ; la page `/banc-tresor` (réservée au super-admin en
  production, lien depuis le banc d'essai) fait la même mesure sur la tablette. Budget :
  150 ms sur la tablette pour le travail du worker, et l'écran jamais figé plus de 50 ms. Les tests unitaires vérifient l'exactitude, pas le chronomètre, qui varierait d'une
  machine de CI à l'autre.
- **Écartée** : enregistrer chaque jour la valeur de la collection dans Firestore. La
  courbe serait exacte et immédiate, mais il faudrait de nouvelles écritures et de
  nouvelles règles, et elle n'avancerait que les jours où quelqu'un ouvre l'app. La passe
  unique suffit tant que le banc tient le budget ; on y reviendra sinon.

### Graphiques en SVG faits maison

Pas de bibliothèque de graphiques : trois composants SVG (courbe, barres verticales, barres
horizontales), dont la géométrie (échelles, graduations, positions) sort de fonctions pures
testées. Ils reprennent les variables du thème (clair et sombre), portent un `role="img"` et
un libellé qui donne les valeurs, et affichent leurs chiffres directement sur les barres
plutôt que dans des infobulles, pensées pour la souris.

## Conséquences

- Aucune nouvelle donnée ni nouvelle règle Firestore : l'écran lit les cartes déjà chargées
  pour la collection active. Rien n'est envoyé ailleurs.
- La barre de navigation passe à 4 entrées ; son module (`_nav.scss`) et son commentaire
  « 3 entrées » changent.
- Le Trésor ne règle pas la charge du reste de l'app avec des dizaines de milliers de
  cartes : l'écoute de toute la collection (lectures Firestore à l'ouverture, au regard du
  quota gratuit de 50 000 lectures par jour), le passage quotidien des prix chez TCGdex et
  l'affichage de l'écran Collection. Ces points demandent leur propre étude ; le Trésor,
  lui, n'y ajoute rien.
- Le calcul vit dans un worker : il faut sérialiser les cartes vers lui et maintenir le
  protocole de messages, comme pour le guidage.
- Les graphiques n'ajoutent aucune dépendance et restent légers sur tablette. En contrepartie,
  pas d'interactions avancées (zoom, infobulles) sans les coder soi-même.
- Les premiers jours, la courbe et « Ce qui bouge » ont peu de points : l'historique ne
  commence qu'à l'ajout de chaque carte. L'écran le dit plutôt que d'afficher une courbe
  plate (« La courbe se remplira au fil des jours »).
- La courbe est approximative : elle prend la quantité actuelle de chaque ligne et ignore
  les lignes supprimées (leur historique disparaît avec elles), et `priceHistory` est
  plafonné à 50 points par ligne.
- L'idée « Statistiques à partir de `priceHistory` » de la liste « Plus tard » du backlog
  devient l'épopée E9.
