# 0032 — Versions d'une carte : regroupées à l'affichage, un document par version

- **Statut** : Acceptée (modèle « un document par version » et blocs de la fiche remplacés par [0036](0036-exemplaires-en-lignes.md))
- **Date** : 2026-12-24

## Contexte

Un enfant peut avoir la même carte dans plusieurs versions (une Normale et une Reverse,
par exemple), chacune en plusieurs exemplaires. Les données le permettent déjà : un
document par carte et par version, d'id `<tcgdexId>_<variant>`, avec sa quantité, son état
et son prix (ADR 0023, ADR 0022). Mais la page Collection montrait une vignette par
document, et la fiche carte une seule version, avec un bouton « Changer de version » qui
*déplaçait* la carte vers une autre version au lieu d'en ajouter une.

## Décision

- **Données inchangées** : un document par version. Le regroupement par `tcgdexId` se fait
  à l'affichage, par une fonction pure (`regrouperParCarte`).
- **Page Collection** : une vignette par carte. Elle montre le nombre total d'exemplaires,
  la version si elle est seule et n'est pas la Normale, sinon « N versions », et le prix
  unitaire de la version la plus chère. Le tri « Les plus chères » et le rang (« ta carte
  la plus chère ») suivent ce même prix ; « Les plus récentes » suit l'ajout de version le
  plus récent. « N cartes différentes » compte les cartes, pas les versions.
- **Fiche carte** : URL `/collection/<tcgdexId>` ; un ancien lien
  `/collection/<tcgdexId>_<variant>` mène à la même fiche. Elle liste les versions
  possédées, chacune avec son prix unitaire, son compteur et son état. Le compteur
  s'arrête à 1 ; chaque version a son bouton « Retirer » (avec confirmation). Retirer la
  dernière version retire la carte et ramène à la collection.
- **« Ajouter une version »** remplace « Changer de version » : il propose les versions
  connues de TCGdex (toutes sans réseau) que l'enfant n'a pas encore. La nouvelle version
  reprend nom, numéro et image de la carte, avec 1 exemplaire et son propre prix estimé.
  Pour corriger une erreur de version, on ajoute la bonne puis on retire la mauvaise.
- **Prix** : le bloc « Elle vaut » affiche la valeur de tous les exemplaires (somme des
  prix × quantités) quand il y en a plusieurs, le prix unitaire sinon ; l'historique de
  chaque version est montré sous son nom.
- `CollectionRepository.changerVariante` et le déplacement d'un document (ADR 0023,
  « Conséquences ») sont retirés : plus rien ne les utilise.

## Conséquences

- Aucune migration, aucune règle Firestore à changer.
- La fiche et la collection lisent la même liste en direct : ajouter ou retirer une
  version se voit partout tout de suite.
- Le prix unitaire d'une vignette est celui de la version la plus chère : une carte en
  Normale à 1 € et en Reverse à 5 € s'affiche à 5 €. La valeur totale reste exacte.
- Plus de fusion de deux versions sur la fiche : ce cas n'existe plus, chaque version
  gardant sa ligne.
