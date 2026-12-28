# 0048 — Grosses collections : passage des prix sobre, écoute unique, grille virtuelle

- **Statut** : Acceptée
- **Date** : 2026-12-26

## Contexte

Une collection peut compter plusieurs dizaines de milliers de cartes, avec beaucoup de
doubles : de l'ordre de 5 000 à 15 000 lignes (il existe environ 20 000 cartes papier
françaises). Le banc de volumétrie ([`perf/README.md`](../../perf/README.md), 26/12/2026)
mesure, sur une tablette simulée (processeur ralenti ×4) :

- **Passage quotidien des prix (ADR 0025)** : à 5 000 lignes, moins d'une ligne par seconde,
  l'appli bloquée 98 % du temps pendant environ 1 h 40. Chaque `updateDoc` relance un
  instantané de toute la collection (conversion, regroupement, tri, comparaison de la
  grille) : le coût du passage croît comme N² (≈ 6 h à 10 000 lignes).
- **Quotas Spark** : le passage écrit chaque ligne chaque jour, même à prix inchangé (la
  date de relevé change). Au-delà de 20 000 écritures par jour, toutes les écritures de
  l'appli (scans compris) sont refusées jusqu'à la remise à zéro.
- **Écran Collection** : à 9 000 lignes, grille visible en 20 s, dont 10 s figée d'un
  bloc ; 42 000 éléments dans la page, jusqu'à 440 Mo de tas.
- Chaque écran ouvre sa propre écoute de toute la collection (Collection, fiche, Séries).

## Décision

### Passage des prix

- **N'écrire une ligne que si son prix change vraiment** : écart d'au moins **5 % et
  0,10 €** avec l'estimation actuelle, ou apparition / disparition du prix. La même règle
  décide l'ajout à `priceHistory` (remplace le « au centime près » de l'ADR 0004) : les
  50 points couvrent alors des mois et non des semaines.
- `estimatedPrice.fetchedAt` devient la **date du relevé qui a fixé ce prix** ; la fiche
  affiche « inchangé depuis le … ».
- **Rotation sur la semaine** : une version dont le prix affiché est **inférieur à 1 €**,
  ou sans prix, n'est relue qu'une fois par semaine, le jour donné par un hachage de
  `<tcgdexId>_<variant>` modulo 7 (charge étalée). Les autres versions sont relues chaque
  jour. Une ligne sans `details` est relue quel que soit le jour (ADR 0034), de même que,
  depuis l'[ADR 0056](0056-cartes-incompletes.md), une ligne sans image ou sans prix.
- **Une lecture TCGdex par version** (`tcgdexId` + `variant`), pas par ligne : toutes les
  lignes d'une version reçoivent le même prix (ADR 0036).
- **« Relu aujourd'hui » rangé dans la collection** : champ `prixRelusLe` du document
  `collections/{id}` (date du dernier passage complet), écrit une fois à la fin du passage,
  au lieu de la date de chaque ligne. Écrit par `owner` et `editor` (règle
  `marquePrixRelus`, ce champ seul) ; supprimé avec la collection. Il remplace le test
  `fetchedAt` d'aujourd'hui de l'ADR 0025 ; la clé `localStorage` reste pour ne pas relire
  la collection à chaque retour sur l'app. (Un sous-document `suivi/prix` était prévu : le
  champ évite une règle de plus et le découpage des suppressions.)
- **Écritures par lots de 50 lignes** (`writeBatch`) : un instantané par lot, plus un par
  ligne. Pas plus de 50 : avec le cache persistant, le SDK Firestore range dans IndexedDB
  l'objet du lot entier une fois par écriture, un lot de k lignes coûte donc k² (mesuré :
  500 lignes figent la tablette 60 s d'un bloc).
- **Plafond de 5 000 écritures par jour**, par collection et par appareil (compteur dans
  `localStorage`) : au-delà, le passage s'arrête sans être retenu et reprend le lendemain.
  Par jour et non par passage, car un passage se relance à chaque retour sur l'app.
  Garde-fou contre le quota, jamais atteint en temps normal.

### Lecture et affichage

- **Une seule écoute par collection**, partagée par tous les écrans (`share` avec la
  dernière liste rejouée), gardée 10 s après le départ du dernier abonné pour passer d'un
  écran à l'autre sans relecture. La fiche ne regroupe plus toute la collection : seulement
  ses lignes, et son rang de prix compte au plus 10 cartes plus chères.
- Une écoute en erreur affiche l'erreur ; une liste vide lue dans le cache, que le serveur
  n'a pas confirmée, n'est pas émise : jamais « Aucune carte pour l'instant » à tort.
- **Défilement virtuel de la grille** : seules les rangées proches de l'écran existent dans
  la page. Fait maison (`grille-virtuelle.ts`) plutôt qu'avec le CDK : la grille défile
  dans la zone de contenu de la coquille, sous une barre collante, et garde ses colonnes
  CSS (3 à 6) ; on lit leur nombre et on mesure une rangée. La position est retrouvée au
  retour de la fiche ; une nouvelle recherche, de nouveaux filtres ou un nouveau tri
  ramènent au début des résultats.
- Le Trésor garde ses propres règles ([ADR 0047](0047-ecran-tresor.md)) : calcul en une
  passe dans un Web Worker, relancé après une pause quand la liste change, sans écriture
  Firestore. Les écritures par lots du passage lui donnent moins de listes à recalculer.

### Reporté

- **Lectures à l'ouverture** : une ouverture plus de 30 min après la précédente relit
  toute la collection (N lectures facturées, 50 000 par jour sur Spark). Une
  synchronisation par différence (champ `majLe` sur chaque ligne, requête des seules
  lignes changées) ferait l'objet d'un ADR à part, si les lectures deviennent le goulot
  après ces changements. **Décidé dans l'[ADR 0049](0049-synchronisation-par-difference.md)** (champs
  `updatedAt` et `deletedAt`, cache sans plafond).

## Conséquences

- Écritures quotidiennes ramenées aux seules variations réelles, plus la date du
  passage : un passage de 10 000 lignes reste loin du quota.
- Un passage n'est plus en N² : le nombre d'instantanés suit le nombre de lots.
- Les cartes à moins de 1 € ont un prix qui peut avoir jusqu'à une semaine de retard, et
  un historique moins fin (seuil de 5 %). Sans effet visible sur la valeur totale.
- `priceHistory` existant garde ses points au centime : seuls les nouveaux points suivent
  le seuil.
- Une règle de plus sur la collection (`marquePrixRelus`) et ses tests.
- Le défilement virtuel complique un peu la grille (hauteur de rangée fixe, retour à la
  position après la fiche).
- La suppression d'une collection de plus de 20 000 lignes dépasse le quota du jour : elle
  reprend le lendemain (limite connue, non traitée ici).
