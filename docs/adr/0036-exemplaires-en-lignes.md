# 0036 — Exemplaires en lignes : un document par ligne, id aléatoire, tableau éditable sur la fiche

- **Statut** : Acceptée (confirmation d'un doublon au scan retirée par [0052](0052-exemplaires-par-version-au-scan.md))
- **Date** : 2026-12-25

## Contexte

La fiche carte montre, sous « Tes exemplaires », un bloc par version possédée : nom et
prix, compteur, puces d'état, bouton « Retirer » ([ADR 0032](0032-versions-d-une-carte.md)).
Chaque bloc prend beaucoup de place pour peu d'information, et le modèle est trop rigide :
une version n'a qu'un seul état. Un enfant qui a deux Normale en bon état et une Normale
abîmée ne peut pas le dire.

La cause est dans les données : l'id du document est `<tcgdexId>_<variant>`
([ADR 0023](0023-id-carte-deterministe.md)). Il ne peut donc exister qu'un document par
version, et l'état (`condition`) s'applique à tous ses exemplaires.

## Décision

### Données : un document par ligne

- Un document de `collections/{id}/cards` décrit **une ligne** : une version, un état
  (facultatif), une quantité. Les champs ne changent pas
  ([ADR 0019](0019-modele-carte-collection.md)).
- **L'id d'un nouveau document est aléatoire** (id automatique de Firestore). `idCarte`
  disparaît. Les documents existants gardent leur id `<tcgdexId>_<variant>` : c'est un id
  comme un autre, **aucune migration**.
- **Pas de contrôle des doublons** : plusieurs lignes peuvent avoir la même version, et
  même la même version et le même état. Rien ne les fusionne.
- Le regroupement par `tcgdexId` pour la collection reste à l'affichage
  (`regrouperParCarte`, ADR 0032). Les quantités s'additionnent, ligne par ligne.

### Fiche carte : un tableau

- « Tes exemplaires » devient un **tableau** : une ligne par document, colonnes
  **Version**, **État**, **Quantité**, et un bouton **Supprimer** (corbeille).
- **Toucher une case ouvre un petit bloc d'édition** ancré sous la case :
  - Version : la liste des versions connues de TCGdex pour cette carte ;
  - État : la grille Cardmarket complète, et « Je ne sais pas » (retire l'état) ;
  - Quantité : − / +, minimum 1 (pour retirer la ligne, c'est la corbeille).

  Chaque choix est écrit tout de suite. Le bloc se ferme en touchant ailleurs ou avec
  Échap.
- **La corbeille** demande confirmation, comme aujourd'hui. Supprimer la dernière ligne
  retire la carte et ramène à la collection (ADR 0032).
- **Dernière ligne du tableau : « Ajouter une version »**. Elle propose toutes les versions
  connues de TCGdex, y compris celles déjà présentes. La nouvelle ligne a 1 exemplaire,
  sans état.
- Cases d'au moins 44 px de haut : l'appli est utilisée par un enfant, sur tablette.
- **Lecteur** (`viewer`) : même tableau, sans bloc d'édition, sans corbeille, sans ligne
  d'ajout.

### Changer la version d'une ligne

Changer la version d'une ligne réécrit `variant`, `estimatedPrice` (prix de la nouvelle
version, [ADR 0022](0022-prix-estime-cardmarket.md)) et `priceHistory` sur **le même
document** : l'id ne dépend plus de la version, rien n'est déplacé. Le prix et l'historique
sont recopiés d'une autre ligne de la même version s'il en existe une ; sinon le prix est
lu sur TCGdex et l'historique repart de zéro. Si le prix ne peut pas être lu (hors ligne),
`estimatedPrice` vaut `null` et le passage quotidien le complétera
([ADR 0025](0025-rafraichissement-prix-client.md)).

### Prix

- Chaque ligne garde son `estimatedPrice` et son `priceHistory`. Les lignes d'une même
  version ont le même prix estimé : le passage quotidien les met à jour une par une, avec
  le même prix TCGdex.
- Une nouvelle ligne d'une version déjà présente **recopie le prix et l'historique** d'une
  ligne de cette version. Les historiques restent ainsi identiques entre lignes.
- La fiche affiche l'historique **une fois par version** (celui de sa ligne la plus
  ancienne).
- `verifiedPrice` (E8-04) sera **par ligne** : le prix réel d'un exemplaire dépend de son
  état.

### Ajout depuis le scan

`CollectionRepository.ajouter` ne lit plus un document par son id. Il cherche par requête
les lignes de même `tcgdexId` et de même `variant` (deux égalités : les index
automatiques de Firestore suffisent, pas d'index composé) :

- aucune ligne : une nouvelle ligne est créée, sans état ;
- au moins une : `dejaPresente`, et l'écran demande confirmation comme aujourd'hui
  (ADR 0023). Le +1 va à **la ligne sans état de cette version** (la plus ancienne s'il y
  en a plusieurs). S'il n'y en a pas, une nouvelle ligne sans état est créée : un exemplaire
  scanné n'a pas d'état connu.

## Conséquences

- La fiche est plus compacte et plus souple : plusieurs états pour une même version,
  correction d'une version sans retirer puis rajouter la ligne.
- Les règles Firestore ne changent pas : elles ne vérifient pas l'id des cartes
  (ADR 0023). Les tests des règles restent valables.
- Doublons possibles, et assumés : deux lignes identiques s'affichent côte à côte. Rien
  ne les fusionne automatiquement.
- Changer l'état d'une ligne de 3 exemplaires change les 3. Pour séparer un exemplaire,
  on baisse la quantité et on ajoute une ligne.
- Le passage quotidien écrit un peu plus de documents (une écriture par ligne au lieu
  d'une par version), ce qui reste négligeable pour le quota Spark.
- La recherche d'une carte déjà présente passe par une requête et non plus par la
  lecture d'un id connu. Hors ligne (E6-06), elle répondra depuis le cache local.
- ADR 0023 est remplacé : l'id déterministe et la règle « une ligne par carte et par
  variante » disparaissent. La confirmation avant d'ajouter un exemplaire est conservée.
- ADR 0032 reste valable pour l'affichage regroupé et l'URL de la fiche. Son modèle « un
  document par version » est remplacé.
