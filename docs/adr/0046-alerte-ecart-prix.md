# 0046 — Alerte quand l'estimation s'écarte du prix vérifié : 50 % et 2 €

- **Statut** : Acceptée
- **Date** : 2026-12-26

## Contexte

Un exemplaire peut avoir un prix vérifié, saisi à la main ([ADR 0042](0042-saisie-prix-verifie.md)),
qui prime sur l'estimation Cardmarket rafraîchie chaque jour. Si le marché bouge, ou si le
prix a été mal tapé, le prix vérifié affiché devient faux sans que rien ne le signale. La
pastille orange ([ADR 0044](0044-badge-prix-verifie.md)) ne regarde que l'âge du prix, pas
son écart avec Cardmarket. Le backlog (E8-07) demande une alerte, seuil à définir.

## Décision

- **Seuil** : alerte quand l'écart entre l'estimation et le prix vérifié d'une ligne atteint
  **à la fois 50 % du prix vérifié et 2 €**, dans un sens ou dans l'autre. Le pourcentage
  repère les vrais changements ; le plancher en euros évite d'alerter pour des centimes
  (0,50 € vérifié, 1,20 € estimé : pas d'alerte). Calcul au centime, un écart pile au seuil
  alerte. Fonction pure `ecartPrix` ; seuils dans `ECART_RELATIF_ALERTE` et
  `ECART_EUROS_ALERTE`.
- **Affichage** : sur la fiche seulement, une ligne de texte **sous le tableau des
  exemplaires** par ligne concernée, précédée d'un triangle orange (`--attention`) :
  « Holo (Quasi neuve) : Cardmarket l'estime à 16,00 €, bien plus que ton prix
  (10,00 €). Regarde s'il a changé. » La ligne est nommée par sa version, et son état
  s'il est connu, pour la distinguer d'une autre ligne de la même version.
- Pas de `role="alert"` : le message est là dès l'ouverture de la fiche, il n'a pas à être
  annoncé comme un événement. La liste porte le nom « Prix à revoir ».
- Les vignettes de la page collection ne changent pas. Les lecteurs voient aussi le message.
- Rien de stocké : l'alerte se calcule à l'affichage, à partir des deux prix déjà dans la
  ligne. Rien ne change dans Firestore ni dans les règles.

## Conséquences

- Le message disparaît de lui-même quand le prix vérifié est corrigé, retiré, ou quand
  l'estimation se rapproche.
- Une estimation absente (Édition 1, reverse non cotée) ne déclenche jamais d'alerte.
- Les seuils sont des constantes : les changer est une ligne de code et cette ADR à revoir.
