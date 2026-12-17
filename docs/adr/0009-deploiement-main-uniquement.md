# 0009 — Déploiement à chaque push sur `main`, sans prévisualisation de PR

- **Statut** : Acceptée
- **Date** : 2026-12-17

## Décision

- Workflow `ci` : lint, tests unitaires, tests des règles Firestore, build (PR et `main`).
- Workflow de déploiement : à chaque push sur `main`, déploiement de Hosting et des règles
  Firestore, après réussite de la CI.
- Pas de canal de prévisualisation par PR.
- Le compte de service n'existe que dans les secrets GitHub.

## Conséquences

Un seul environnement (production). Les essais se font en local avec les émulateurs.
