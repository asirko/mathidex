# 0022 — Prix estimé : tendance Cardmarket selon la variante

- **Statut** : Acceptée ; Édition 1 modifiée par l'[ADR 0053](0053-prix-approximatif-edition-1.md)
- **Date** : 2026-12-23

## Contexte

TCGdex fournit, pour chaque carte, les statistiques du guide des prix Cardmarket
(`pricing.cardmarket`, en euros), vérifiées sur l'API réelle le 2026-12-23 :

- les champs sans suffixe (`avg`, `low`, `trend`, `avg1`, `avg7`, `avg30`) sont le prix de
  la carte elle-même : la normale, ou la holo pour une carte qui n'existe qu'en holo ;
- les champs `-holo` sont ceux de la **reverse** (« reverse holo » chez Cardmarket). Pour
  une carte sans reverse, ils valent `null`, `0`, ou un chiffre sans rapport (Dracaufeu du
  Set de base : `trend-holo` 123 € contre `trend` 372 €) ;
- il n'y a **aucun prix propre à l'Édition 1** : Dracaufeu Édition 1 (`base1-4`) n'a que le
  prix générique de la carte.

Il faut en tirer un seul `estimatedPrice` par carte de la collection, selon sa variante.

## Décision

- **Statistique** : le prix tendance `trend` ; s'il manque, la moyenne sur 30 jours
  `avg30`. `trend` est le prix que Cardmarket met en avant, et il est assez stable pour ne
  pas allonger l'historique à chaque petite variation (ADR 0004). `low` est souvent
  irréaliste, `avg` trop volatil.
- **Variante** :
  - `normal` et `holo` → champs sans suffixe ;
  - `reverse` → champs `-holo` uniquement, sans repli sur le prix de la normale ;
  - `firstEdition` → pas d'estimation (`null`).
- **Valeur nulle** : un prix `0` vaut absence de prix (`null`), comme une valeur manquante
  ou invalide, plutôt qu'un faux 0 € (ADR 0019).
- `fetchedAt` est l'heure de la lecture par l'app, pas la date `updated` de TCGdex : c'est
  elle qui dira quand rafraîchir (E8-03).
- Code : [`prix-estime.ts`](../../src/app/data/prix/prix-estime.ts), fonction pure testée,
  et [`prix-estime.service.ts`](../../src/app/data/prix/prix-estime.service.ts).

## Conséquences

- Une Édition 1, ou une reverse que Cardmarket ne cote pas à part, n'a pas d'estimation :
  le prix vérifié saisi à la main (E8-04) prend le relais.
- Pas de prix trompeur : une Édition 1 vaut souvent bien plus que le prix générique.
- Si TCGdex ajoute un jour un prix Édition 1, il suffira d'adapter la fonction pure.
