# E5-03 — `TcgdexService` : extensions, cartes d'une extension, carte par id

- **Qui** : session Claude Code
- **Branche** : claude/e5-03-tcgdex (partie de claude/amazing-haibt-db63ef, E5-01/E5-02)
- **Démarrée le** : 2026-12-20

## Objectif

Client TCGdex maison sur `HttpClient` ([ADR 0016](../adr/0016-client-tcgdex-httpclient.md)),
langue `fr`, chaque appel mis en cache dans IndexedDB via `APP_CACHE.getOrFetch`.

## Critères de fin

- Types TypeScript limités aux champs utiles (prix Cardmarket compris), dans `src/app/data/tcgdex/`.
- Transformations (URL d'image, normalisation) en fonctions pures testées.
- Service testé avec `HttpTestingController` : mise en cache, repli hors ligne, 404.
- `npm run lint`, `npm test`, `npm run build` passent.

## Notes

- `provideHttpClient` absent de `app.config.ts` : à signaler, ne pas modifier le shell.
