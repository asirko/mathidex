# 0050 — Choix des écrans gardés pendant la navigation

- **Statut** : Acceptée
- **Date** : 2026-12-27

## Contexte

Le routeur détruit une page quand on la quitte : filtres, tri, recherche et défilement
étaient perdus. Ouvrir une carte ou passer par un autre onglet obligeait à tout refaire.

## Décision

- `EtatEcransService` garde un signal par choix, **par collection**. La page l'utilise à la
  place de son propre signal : rien à enregistrer en partant, rien à relire en arrivant.
- **En mémoire seulement** : à la réouverture de l'application, les écrans repartent de leurs
  réglages par défaut. Un filtre oublié la veille ferait croire que des cartes ont disparu.
- Gardés : recherche, filtres et tri de la Collection ; filtre de la liste des séries ; filtre
  de chaque série ; découpage « Valeur par… » du Trésor ; défilement de Séries, d'une série,
  du Trésor et du Top 10 (`garderDefilement`). La grille Collection garde le sien (ADR 0048).
- Pas gardés : volets ouverts, saisies de formulaires, étapes du scan.
- Un raccourci l'emporte (`/tresor?par=serie`), puis est retiré de l'adresse : « précédent »
  retrouve ainsi le dernier choix.

## Conséquences

- Un nouvel écran avec des choix les déclare par `EtatEcransService.etat(cle, defaut)`.
- Une mise à jour ou une déconnexion recharge la page, et efface donc ces choix.
- Remplace la dernière conséquence de l'[ADR 0035](0035-tri-avec-sens-et-filtres-de-carte.md).
