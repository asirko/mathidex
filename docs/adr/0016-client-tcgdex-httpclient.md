# 0016 — Client TCGdex maison sur `HttpClient`, sans `@tcgdex/sdk`

- **Statut** : Acceptée
- **Date** : 2026-12-20

## Contexte

L'[ADR 0007](0007-tcgdex-direct-cache-indexeddb.md) prévoit d'appeler TCGdex depuis le
navigateur, en `fr`, via le SDK officiel `@tcgdex/sdk` « s'il s'intègre bien », avec un
cache IndexedDB. Évaluation de la version 2.9.0 (E5-01) :

- **Poids** : très léger, environ 7 Ko minifiés / 2,5 Ko gzip avec ses dépendances. Licence MIT.
- **Langue** : `new TCGdex('fr')` suffit ; l'URL est `https://api.tcgdex.net/v2/fr/…`.
- **Cache** : `localStorage` dans le navigateur (quota d'environ 5 Mo, sérialisation
  synchrone sur le thread principal), TTL global d'une heure. L'interface de cache est
  **synchrone** (`cache.get(path)` sans `await`) : impossible d'y brancher IndexedDB, qui
  est asynchrone. Il faudrait la désactiver et refaire le cache autour du SDK.
- **Réseau** : appelle `window.fetch` directement, hors de `HttpClient` : pas de tests avec
  `HttpTestingController`, pas d'intercepteurs, pas d'intégration aux signals / RxJS.
  Ajoute un en-tête `user-agent` personnalisé, qui peut déclencher une requête *preflight*
  CORS selon le navigateur.
- **Erreurs** : un 404 renvoie `undefined` sans distinction ; seules les erreurs 5xx lèvent.
- **Types** : les interfaces exportées (`Card`, `SetResume`…) n'incluent pas les prix
  Cardmarket dont l'E8 a besoin.
- **Service worker** : aucune incompatibilité (il ne voit que des `fetch`), mais aucun
  avantage non plus.

Nos besoins se limitent à trois appels (liste des extensions, cartes d'une extension,
carte par id).

## Décision

- On **n'utilise pas** `@tcgdex/sdk`.
- Un `TcgdexService` maison (E5-03) appelle l'API REST TCGdex avec `HttpClient`, langue `fr`.
- Nos propres types TypeScript décrivent les réponses utiles (prix Cardmarket compris).
- Le cache est notre cache IndexedDB générique (clé, TTL) d'E5-02, la logique
  d'expiration étant en fonctions pures testées.

## Conséquences

- Une dépendance de moins ; contrôle total des requêtes, des erreurs et du cache.
- Les appels se testent avec `HttpTestingController`.
- Les types sont à maintenir nous-mêmes si l'API TCGdex évolue (champs peu nombreux).
- Précise l'ADR 0007, qui reste valable pour le reste (appels directs, cache IndexedDB,
  images sur le CDN de TCGdex).
