# 0014 — Aucune clé API versionnée, config Firebase générée

- **Statut** : Acceptée
- **Date** : 2026-12-18

## Contexte

La clé web Firebase était commitée dans `src/environments/firebase-config.ts`, considérée
comme publique par nature. GitHub l'a signalée comme secret exposé dans ce dépôt public.
Elle a été supprimée dans Google Cloud le 2026-12-18.

## Décision

**Aucune clé API, d'aucune sorte, n'est jamais versionnée.** C'est une règle absolue.

- `src/environments/firebase-config.ts` est ignoré par git et généré par
  `scripts/firebase-config.mjs` (`npm run config:firebase`, lancé avant `start`, `build`,
  `watch`, `test` et `lint`).
- La clé vient de la variable `FIREBASE_API_KEY` ou du fichier `.env` local (ignoré).
- En CI, elle vient du secret GitHub `FIREBASE_API_KEY` ; un build hors pull request échoue
  si elle manque. Sans clé (dev, PR), une clé factice suffit pour les émulateurs.
- La clé est restreinte dans Google Cloud (référents HTTP du site, API Firebase).

## Conséquences

- Il faut créer le secret GitHub `FIREBASE_API_KEY` et un `.env` local pour viser le vrai
  projet en local.
- La clé reste lisible dans le JS déployé (c'est le fonctionnement de Firebase) : la
  restriction de la clé et `firestore.rules` restent indispensables.
- L'ancienne clé reste dans l'historique git, mais elle est supprimée et donc inutilisable.
