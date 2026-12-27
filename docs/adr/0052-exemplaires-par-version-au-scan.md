# 0052 — Scan : exemplaires saisis par version, en une seule écriture

- **Statut** : Acceptée
- **Date** : 2026-12-27

## Contexte

La saisie de cartes à la chaîne n'ajoutait qu'un exemplaire d'une version à la fois. Une
carte possédée en quatre exemplaires demandait quatre scans, et chaque exemplaire après le
premier demandait en plus une confirmation (« Tu as déjà Pikachu. En ajouter une ? »,
[ADR 0023](0023-id-carte-deterministe.md), gardée par l'[ADR 0036](0036-exemplaires-en-lignes.md)).

## Décision

- Après le choix de la carte, l'écran reprend le **tableau des exemplaires** de la fiche
  (ADR 0036), réduit à la saisie : une ligne par version connue de TCGdex, « Édition 1 »
  comprise, avec **ce que l'enfant en a déjà** et un **compteur − / +** toujours visible.
- La version la plus courante part à 1 (normale, sinon holo) : une carte seule s'ajoute
  toujours en un toucher. De 0 à 99 exemplaires par version, au moins un en tout.
- **Plus de question pour un doublon** : la colonne « Déjà » la remplace.
- **Tout est écrit en un seul lot** (`writeBatch`), au moment de valider : tout est ajouté,
  ou rien. Après un échec, « Réessayer » n'ajoute rien en double.
- La règle de l'ADR 0036 ne change pas : les exemplaires vont à la plus ancienne ligne sans
  état de leur version, sinon à une nouvelle ligne au prix de ses sœurs.
- « Déjà » vient d'une requête sur `tcgdexId`, sans ouvrir l'écoute de toute la collection
  (coûteuse sur une grosse collection, [ADR 0048](0048-grosses-collections.md)). Le tableau
  ne l'attend pas, et son échec n'empêche pas d'ajouter.
- L'état se règle ensuite sur la fiche : le demander ici ralentirait la chaîne.

## Conséquences

- Quatre exemplaires, même de versions différentes : un scan et une validation.
- Une carte scannée deux fois par erreur est ajoutée deux fois si l'enfant ne regarde pas la
  colonne « Déjà » ; la quantité se corrige sur la fiche.
- Une carte possédée seulement dans une version moins courante demande de baisser la version
  proposée d'avance, puis de monter l'autre.
- La requête par `tcgdexId` seul utilise l'index automatique ; les règles ne changent pas.
