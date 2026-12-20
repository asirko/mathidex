# E5-02 — Cache IndexedDB générique (clé, TTL)

- **Qui** : session Claude (worktree `amazing-haibt-db63ef`)
- **Branche** : claude/amazing-haibt-db63ef
- **Démarrée le** : 2026-12-20

## Objectif

Un cache clé/valeur persistant dans IndexedDB, avec durée de vie (TTL) par entrée, pour
les données TCGdex (listes d'extensions, cartes) — ADR 0007.

## Critères de fin

- Logique d'expiration en fonctions pures testées (Vitest).
- Service de cache utilisable par le futur `TcgdexService` (E5-03).
- `npm run lint`, `npm test`, `npm run build` verts.

## Notes
