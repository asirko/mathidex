# 0011 — Design « Arène » : thèmes clair et sombre, tablette et téléphone

- **Statut** : Acceptée
- **Date** : 2026-12-17

## Contexte

L'utilisateur principal est Mathis, 10 ans, sur tablette (portrait et paysage), dans des
pièces lumineuses comme sombres. Ses parents l'aident parfois depuis leur téléphone
(voir [0012](0012-collection-partagee.md)).

Ce qui compte pour lui, par ordre d'importance :

1. savoir combien vaut sa collection (quelques chiffres, quelques stats) tout en pouvant
   fouiller dans ses cartes ;
2. compléter des séries : voir les cartes qui lui manquent, par bloc et par série ;
3. au même niveau : montrer ses cartes rares.

Pistes écartées : un style enfantin (cartoon, contours épais), jugé trop jeune ; un style
« appli boursière » (courbe au jour le jour, variation en %), qui ne correspond pas au
rythme d'une collection : les cartes arrivent de temps en temps, pas tous les jours.

## Décision

### Identité

- Style **Arène**, inspiré des interfaces de jeux vidéo : ton adolescent plutôt
  qu'enfantin.
- Police **Chakra Petch** (anguleuse) pour les titres et les chiffres, servie par notre
  Hosting (pas de CDN, comme pour Tesseract). Texte courant : même police ou police
  système, à trancher au maquettage.
- Panneaux à **coin coupé** (en haut à droite), barres de progression nettes.
- Rien d'officiel Pokémon (logo, police, Pokéball, visuels) : les seules images Pokémon
  affichées sont celles des cartes, fournies par TCGdex.

### Thèmes clair et sombre

- Les deux thèmes existent dès le départ, définis par des variables CSS (aucune couleur
  en dur dans les composants).
- L'appli suit le réglage de l'appareil (`prefers-color-scheme`), avec un bouton pour
  forcer clair ou sombre (choix mémorisé sur l'appareil).

| Rôle | Sombre | Clair |
| --- | --- | --- |
| Fond | `#0E1020` | `#F3F4F9` |
| Panneau | `#1A1D36` | `#FFFFFF` |
| Panneau secondaire | `#24284A` | `#E8EAF4` |
| Texte | `#F2F3FA` | `#15172C` |
| Texte secondaire | `#8D92B5` | `#5E6386` |
| Trait / bordure | `#2E3360` | `#D5D8E8` |
| Or (valeur, rare) | `#F5B82E` | `#B87A00` |

Valeurs de départ, à ajuster au maquettage en vérifiant les contrastes (WCAG AA).

### Règles de couleur

- **L'or est réservé à la valeur** (montants en euros) **et aux cartes rares**, jamais à
  un bouton ou à une décoration.
- **Code rareté** : un liseré sous chaque carte — gris (commune), bleu (peu commune et
  rare), violet (ultra), or (secrète). Correspondance exacte avec les raretés TCGdex à
  établir au maquettage.
- **Carte manquante** : emplacement en pointillés avec un « ? ».

### Pas de « cours de bourse »

- Pas de variation à la semaine, pas de pourcentage, pas de courbe au jour le jour.
- La valeur évolue avec les **ajouts de cartes** : on montre par exemple ce que la
  dernière carte a apporté. Les vues d'évolution se décident au maquettage (D-02).

### Formats

| Format | Navigation | Grille de cartes |
| --- | --- | --- |
| Téléphone portrait | barre en bas | 3 colonnes |
| Tablette portrait | barre en bas | 4 à 5 colonnes |
| Tablette paysage | barre sur le côté | 6 colonnes |

- Le téléphone en paysage fonctionne, sans mise en page dédiée.
- Navigation à **3 entrées** : Collection, Scanner, Séries. « Scanner » est toujours
  visible et mis en avant.
- Sur téléphone, l'accueil empile la valeur et les chiffres ; le viseur de scan occupe
  tout l'écran.

### Ergonomie

- Zones tactiles d'au moins **48 px** ; texte d'au moins **14 px**.
- Textes courts, en tutoiement, sans jargon.
- Animations courtes, réservées aux moments forts (ajout d'une carte, d'une rare),
  désactivées si l'appareil demande moins d'animations (`prefers-reduced-motion`).
- Quand un parent consulte la collection de Mathis, un bandeau discret « Collection de
  Mathis » le rappelle en haut de l'écran.

## Conséquences

- Les maquettes (D-02) sont faites pour le téléphone et la tablette, en clair et en sombre.
- Le thème est posé une fois dans `src/styles.scss` (variables) et repris par le shell
  (E0-11).
- La police est un fichier à embarquer dans le build (quelques dizaines de ko), à mettre
  en cache par le service worker.
- La vue « séries » avec les cartes manquantes devient une fonctionnalité à part entière
  (tâche E6-07).
