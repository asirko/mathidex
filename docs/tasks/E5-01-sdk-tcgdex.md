# E5-01 — Évaluer `@tcgdex/sdk` face à un client `HttpClient`

- **Qui** : session Claude (worktree `amazing-haibt-db63ef`)
- **Branche** : claude/amazing-haibt-db63ef
- **Démarrée le** : 2026-12-20

## Objectif

Choisir comment l'app interroge TCGdex (en `fr`) : SDK officiel ou client maison basé sur
`HttpClient`, en regardant le poids dans le bundle, la gestion du cache, la langue et la
compatibilité Angular 22 / service worker.

## Critères de fin

- Comparaison documentée ; décision validée par l'utilisateur.
- ADR rédigé si le SDK est écarté (ou si le choix est structurant).

## Notes
