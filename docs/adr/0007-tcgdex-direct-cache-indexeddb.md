# 0007 — TCGdex appelé depuis le navigateur, cache IndexedDB

- **Statut** : Acceptée
- **Date** : 2026-12-17

## Contexte

Les données des cartes et les prix Cardmarket viennent de l'API publique TCGdex, en
français. Pas de serveur intermédiaire.

## Décision

- Appels directs depuis le navigateur avec la langue `fr`, via le SDK `@tcgdex/sdk` s'il
  s'intègre bien (sinon `HttpClient`).
- Les listes d'extensions et de cartes déjà consultées sont mises en cache dans IndexedDB.
- Les images des cartes sont chargées depuis le CDN de TCGdex, pas stockées chez nous.

## Conséquences

- Dépendance à la disponibilité de TCGdex : le cache limite l'impact.
- Les prix ne sont que des estimations ; le prix vérifié saisi à la main prime.
