# 0008 — Aucun outil installé en global

- **Statut** : Acceptée
- **Date** : 2026-12-17

## Décision

- Tous les outils (`@angular/cli`, `firebase-tools`…) sont en devDependencies et appelés
  via `npx` ou les scripts npm.
- Node fixé à 24 (`.nvmrc`, champ `engines`, `engine-strict`), lockfile commité.
- `firebase-tools` en version 15 : c'est la plus récente acceptée par les peerDependencies
  de `@angular/fire` 22.
- La CI utilise `npm ci` puis les binaires locaux.

## Conséquences

Un `npm ci` suffit à retrouver exactement le même outillage, en local comme en CI.
