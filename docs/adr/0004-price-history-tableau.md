# 0004 — `priceHistory` en tableau plafonné à 50 entrées

- **Statut** : Acceptée
- **Date** : 2026-12-17

## Contexte

On veut garder l'historique des prix dès le début pour des statistiques futures, sans
multiplier les lectures Firestore.

## Décision

- `priceHistory` est un tableau `{ eur, date }` dans le document de la carte.
- Une entrée n'est ajoutée **que si le prix change**.
- Le tableau est plafonné à 50 entrées (les plus anciennes sont retirées).

## Conséquences

- Une seule lecture par carte affiche aussi l'historique.
- Si on veut un jour des statistiques lourdes, on migrera vers une sous-collection (nouvel ADR).
