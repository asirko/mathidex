# 0001 — Angular 22 standalone, signals, sans SSR

- **Statut** : Acceptée
- **Date** : 2026-12-17

## Contexte

Application pour une seule famille, utilisée sur tablette, hébergée en statique.

## Décision

- Angular 22 (dernière stable), composants standalone, signals, SCSS, sans Nx.
- Pas de SSR : tout est rendu côté client, l'hébergement reste purement statique.
- Tests unitaires avec le runner par défaut d'Angular (Vitest), lint avec angular-eslint.
- PWA via `@angular/pwa`, utilisable en portrait et en paysage (`orientation: any`).

## Conséquences

- Aucun serveur Node à héberger, compatible avec Firebase Hosting gratuit.
- Pas de référencement, sans importance ici.
