# 0055 — Page d'un Pokémon : toutes ses cartes, possédées ou non

- **Statut** : Acceptée
- **Date** : 2026-12-27
- **Complète** : [0051](0051-pokedex.md)

## Contexte

La page d'un Pokémon ne montrait que les cartes de la collection, une série par rangée.
L'utilisateur veut aussi voir celles qui manquent, sur plusieurs colonnes comme dans
Collection, avec des chiffres clés en tête.

## Décision

- **Cartes qui existent** : tirées de l'index de toutes les cartes françaises, déjà en cache
  pour le scan ([ADR 0018](0018-index-local-des-cartes.md)), par le même rapprochement de nom
  que le Pokédex. TCG Pocket est exclu. L'index ne donne pas la catégorie d'une carte : la
  liste des Dresseurs (0,3 Mo par semaine) sert à écarter « Lien Spirituel Dracaufeu ».
- **Une seule grille**, celle de Collection, de la série la plus ancienne à la plus récente ;
  le nom de la série est sous chaque carte. Filtres « Toutes », « Il me manque », « Celles que
  j'ai », gardés par Pokémon ([ADR 0050](0050-etat-des-ecrans-garde.md)).
- **Carte manquante** : son image en gris, pour savoir quoi chercher ; « ? » sans image.
- **Chiffres clés** : cartes sur celles qui existent, exemplaires, séries, valeur, carte la
  plus chère.
- Un « ? » du Pokédex s'ouvre aussi.
- **On compte des cartes, pas des versions** (normale, reverse…) : les versions possédées sont
  écrites sur la carte, les versions manquantes ne sont pas annoncées. TCGdex les connaît mal
  ([ADR 0054](0054-manques-de-tcgdex.md)) et il faudrait lire la fiche de chaque carte.

## Conséquences

- La collection s'affiche sans attendre l'index ; s'il est illisible, seule la partie
  « manquantes » est absente.
- Sans passage par le scan auparavant, la première ouverture télécharge l'index (environ 5 Mo).
