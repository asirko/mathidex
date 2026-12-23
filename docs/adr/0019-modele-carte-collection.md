# 0019 — Modèle d'une carte de la collection

- **Statut** : Acceptée
- **Date** : 2026-12-23

## Contexte

Le `CLAUDE.md` décrit les champs d'une carte (`collections/{id}/cards/{docId}`), mais pas
les valeurs de son état physique (`condition`), ni le cas d'une carte sans prix
Cardmarket, ni la façon de lire un document mal formé.

## Décision

- **État (`condition`, facultatif)** : la grille de Cardmarket, notre source de prix, en
  anglais dans les données comme les rôles (ADR 0017) : `mint`, `nearMint`, `excellent`,
  `good`, `lightPlayed`, `played`, `poor`. L'interface affiche « Neuve », « Quasi neuve »,
  « Excellente », « Bon état », « Légèrement jouée », « Jouée », « Abîmée ».
- **Variante** : `normal`, `reverse`, `holo`, `firstEdition`, affichées « Normale »,
  « Reverse », « Holo », « Édition 1 ».
- **Prix estimé** : `estimatedPrice` vaut `null` quand Cardmarket n'a pas de prix pour la
  carte (fréquent pour les cartes anciennes ou rares), plutôt qu'un faux 0 €.
- **Dates** : `Date` dans l'app, Timestamp dans Firestore.
- **Lecture** : un document dont un champ obligatoire manque ou est invalide n'est pas
  affiché ; un champ facultatif invalide (état, prix, historique) est ignoré, la carte reste.
  L'historique lu est limité aux 50 entrées les plus récentes (ADR 0004).
- Code : [`collection-card.models.ts`](../../src/app/data/cartes/collection-card.models.ts),
  fonctions pures testées.

## Conséquences

- Un prix selon l'état de la carte reste possible plus tard : les états sont ceux de
  Cardmarket.
- Sept états, c'est beaucoup pour un enfant : la fiche carte (E6-05) pourra mettre en
  avant les plus courants, sans changer les données.
- Les règles Firestore ne valident pas encore la forme des cartes : c'est la lecture
  défensive qui protège l'affichage.
