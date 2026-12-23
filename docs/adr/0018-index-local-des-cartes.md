# 0018 — Index local des cartes TCGdex pour la recherche de candidats

- **Statut** : Acceptée
- **Date** : 2026-12-23

## Contexte

Après l'OCR, il faut proposer au plus 3 cartes TCGdex candidates (E5-04 à E5-06) à partir
d'informations souvent partielles : numéro `NNN/TTT` lu une fois sur deux, code d'extension
presque jamais lu (0/21 au banc, E3-14), nom approximatif (accents perdus : « Salameche »,
lettres mal lues, nom tronqué). Ce qu'offre l'API TCGdex (vérifié le 2026-12-23) :

- **Filtres sur les listes** : `/sets?abbreviation.official=SVI` ou
  `abbreviation.localized=STA` trouvent l'extension d'un code (insensible à la casse).
  `/sets?serie.id=eq:tcgp` liste les extensions de TCG Pocket (jeu mobile, pas de cartes
  physiques).
- **Recherche par nom** : `/cards?name=salam` cherche une sous-chaîne, insensible à la casse
  mais **sensible aux accents** (`name=Salameche` ne renvoie rien), sans joker ni tolérance
  aux fautes. Inutilisable tel quel avec le texte de l'OCR.
- **Recherche par numéro** : les filtres `localId` combinés à l'extension ne renvoient rien.
- **Liste des cartes d'une extension** : `/sets/{id}` (30 à 60 Ko). Le total imprimé (« /198 »)
  désigne 1 à 4 extensions en général, mais le nom seul peut viser n'importe laquelle des
  ~200 extensions.
- **Liste de toutes les cartes** : `/cards` renvoie les 22 349 cartes françaises en version
  courte (`id`, `localId`, `name`, `image`), 2,1 Mo, 4 582 noms distincts. L'`id` est
  `<extension>-<localId>`.

## Décision

- La recherche de candidats s'appuie sur un **index local** construit à partir de trois
  réponses mises en cache dans IndexedDB (cache d'E5-02) :
  - `/sets` (déjà utilisé par `getSets`, 7 jours) : totaux officiels des extensions ;
  - `/cards` (nouvelle méthode `getCardIndex`, 7 jours) : numéro et nom de chaque carte ;
  - `/sets?serie.id=eq:tcgp` (7 jours) : extensions TCG Pocket à exclure ;
  - `/sets?serie.id=eq:base`, `neo`, `ecard` (7 jours) : extensions de l'époque Wizards
    (1999-2003), préférées à score égal quand le copyright lu date de 2003 ou avant.
- Le code d'extension, quand il est lu, est résolu par les filtres `abbreviation.official`
  et `abbreviation.localized` de l'API (une réponse en cache par code).
- La correspondance (numéro, total, nom sans accents, distance d'édition) et le score sont
  des fonctions pures, testées, qui travaillent sur cet index.
- On n'appelle ni `getCard` (une requête par carte) ni `getSet` pour chaque extension.

## Conséquences

- Le premier chargement de l'index coûte 6 requêtes, puis une recherche au plus 2 (le code
  d'extension) et souvent 0 : tout est en cache. La recherche marche hors ligne une fois
  l'index chargé.
- Le premier chargement télécharge 2,1 Mo (non compressés par TCGdex), puis une fois par
  semaine. Acceptable en Wi-Fi sur la tablette ; à surveiller si l'application est utilisée
  en données mobiles.
- Le nom est comparé à **tous** les noms connus : les accents perdus et les fautes de
  lecture n'empêchent plus de trouver la carte.
- Les nouvelles cartes apparaissent au plus 7 jours après leur ajout dans TCGdex.
- Réversible : si le poids devient gênant, on peut revenir à `getSet` pour les extensions
  désignées par le total. La recherche par nom, elle, reste locale : celle de l'API ne
  tolère pas l'absence d'accent, ce qui est exclu (voir ci-dessous).
- L'index sert aussi à la recherche manuelle par nom (E7-03), demandée par l'utilisateur :
  elle doit tolérer les accents, la casse et les fautes de frappe, proposer une
  **autocomplétion** au fil de la saisie, et ne faire aucun appel réseau de plus : la liste
  des cartes est celle de l'index en cache dans le navigateur.
