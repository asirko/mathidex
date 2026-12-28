# 0035 — Tri par critère et sens, filtres « en double » et prix sur la carte regroupée

- **Statut** : Acceptée
- **Date** : 2026-12-25

## Contexte

La page Collection (E6-09) proposait trois tris figés (les plus chères, les plus récentes,
de A à Z) et des filtres par type, variante et rareté. Pour E6-10, l'utilisateur veut :

- trier aussi par quantité, et choisir pour chaque tri l'ordre croissant ou décroissant ;
- filtrer par extension, par cartes en double et par plage de prix (double curseur) ;
- une page plus compacte : recherche, filtres et tri sur une seule ligne ;
- un volet de filtres qui ne passe plus sous la navigation du bas.

Les filtres existants portent sur les **versions** (un document par version, ADR 0032),
regroupées ensuite par carte : avec « Reverse », la vignette ne montre que la reverse.
Or « en double » et le prix se lisent sur la **vignette** : ×N toutes versions comprises,
prix de la version la plus chère.

## Décision

- **Tri = critère + sens** (`{ critere, sens }`) : prix, date d'ajout, nom, quantité ; sens
  `asc` / `desc`. Le volet de tri montre, pour chaque critère, ses deux sens en mots
  (« Les plus chères » / « Les moins chères », « De A à Z » / « De Z à A »…) : un seul
  geste, sans flèche à interpréter. Les cartes sans prix restent à la fin dans les deux
  sens ; à valeur égale, par nom de A à Z.
- **Filtres en deux temps** : type, variante, rareté et extension sur les versions, avant le
  regroupement ; « en double » (quantité ≥ 2) et la plage de prix sur la carte regroupée,
  après, comme la vignette les montre. Une carte sans prix connu n'entre dans aucune plage.
- **Plage de prix par crans** (0, 0,50, 1, 2, 5, 10, 20, 50… €, jusqu'au premier cran qui
  couvre la carte la plus chère) : les prix vont de quelques centimes à des centaines
  d'euros, un curseur linéaire serait inutilisable en bas. Les deux bouts ne bornent pas.
- **Noms d'extension** lus dans la liste des extensions TCGdex (`/sets`, en cache, ADR 0007),
  qui donne aussi l'ordre ; hors ligne sans cache, l'identifiant (`sv03.5`) s'affiche.
  Depuis E6-14, les extensions se choisissent dans un champ avec suggestions, et non plus dans
  une liste de puces, illisible dès que la collection couvre beaucoup d'extensions.
- **Barre unique** (module `outils`) : champ de recherche, bouton « Filtres » et bouton de
  tri dans une capsule ; sur téléphone, les boutons n'ont que leur icône. Les filtres
  choisis s'affichent en puces amovibles sous la barre.
- **Volet borné par la zone de contenu** : celle-ci devient un conteneur de taille
  (`container-type: size`, seulement sur la page collection) et la barre collante est
  limitée à `100cqh` ; le volet défile dedans, son pied reste collé en bas. À l'ouverture,
  la barre remonte en haut de la zone.

## Conséquences

- Tri et filtres restent des fonctions pures testées (`collection-vue.ts`,
  `filtres-collection.ts`) ; aucun changement de données dans Firestore.
- Un appel TCGdex de plus à l'ouverture de la page (liste des extensions), servi par le
  cache la plupart du temps.
- Un conteneur de taille devient le bloc conteneur des éléments `position: fixed` : d'où la
  restriction à la page collection (`:has(.l-cartes)`).
- Tri et filtres ne sont pas mémorisés d'une visite à l'autre (depuis, ils sont gardés tant que
  l'application reste ouverte, [ADR 0050](0050-etat-des-ecrans-garde.md)).
