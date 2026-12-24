# 0034 — Type, rareté et catégorie recopiés dans la carte, repris par le passage quotidien

- **Statut** : Acceptée
- **Date** : 2026-12-24

## Contexte

La page Collection doit pouvoir filtrer les cartes par type (Feu, Eau…), par variante et
par rareté (E6-09). La variante est dans le document carte (ADR 0019), mais pas le type ni
la rareté : ils ne sont que dans la fiche TCGdex de la carte. Les lire à l'ouverture de
la page demanderait une requête TCGdex par carte : lent sur tablette, impossible hors
ligne, et le filtre ne serait prêt qu'une fois tout chargé. Les cartes déjà dans les
collections n'ont pas ces champs. Spark n'a ni Cloud Functions ni tâche planifiée
(ADR 0002).

## Décision

- **Champ `details`** (facultatif) dans `collections/{id}/cards/{docId}` :
  `{ category: string | null, rarity: string | null, types: string[] }`, recopié tel quel
  de la fiche TCGdex française (« Pokémon », « Commune », `["Feu"]`). `null` ou `[]` :
  TCGdex n'a pas la valeur (un Dresseur n'a pas de type). Un champ `details` absent veut
  dire « pas encore recopié ». C'est cette absence qui déclenche la reprise.
- **À l'ajout** (scan) : `details` est tiré de la fiche TCGdex, déjà chargée pour le
  choix de la variante ou lue pour le prix. Une seule lecture sert au prix et aux
  détails. Si la fiche n'a pas pu être lue, la carte est ajoutée sans `details`.
- **Reprise des cartes existantes** : par le passage quotidien qui relit déjà chaque carte
  sur TCGdex pour son prix (ADR 0025), pour éviter un second mécanisme. Une carte est
  relue si son prix n'a pas été lu aujourd'hui **ou** si elle n'a pas de `details`. Une
  seule écriture par carte, qui regroupe le prix et les détails. La clé `localStorage` du
  dernier passage devient `mathidex.cartesRelues.<collectionId>` : l'ancienne clé est
  ignorée, ce qui relance un passage dès le déploiement. Comme pour les prix, seuls
  `owner` et `editor` écrivent.
- **Règles Firestore inchangées** : elles ne valident pas la forme des cartes (ADR 0019).
  La lecture défensive ignore un `details` mal formé, sans perdre la carte.
- **Filtres** : les valeurs proposées sont celles présentes dans la collection, pas toutes
  celles de TCGdex. On combine par « ou » dans un même filtre et par « et » entre deux
  filtres. Une carte sans `details` ne sort pas d'un filtre par type ou par rareté.

## Conséquences

- Le filtre est instantané et marche hors ligne, sans aucune requête TCGdex.
- Une carte ajoutée hors ligne, ou avant le déploiement, n'apparaît dans les filtres par
  type ou par rareté qu'après le premier passage d'un `owner` ou d'un `editor`.
- Une carte inconnue de TCGdex reste sans `details` et est relue à chaque premier passage
  du jour, sans écriture (lecture servie par le cache IndexedDB).
- Si TCGdex corrige une rareté, la copie ne suit pas : on ne réécrit pas un `details`
  existant. C'est acceptable pour un filtre.
- Le coût en écritures reste borné par l'ADR 0025 : la reprise ajoute au plus une
  écriture par carte, une seule fois.
