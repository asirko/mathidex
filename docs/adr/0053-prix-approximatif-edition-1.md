# 0053 — Prix approximatif d'une Édition 1 : cote Cardmarket × écart TCGplayer

- **Statut** : Acceptée
- **Date** : 2026-12-27

## Contexte

L'[ADR 0022](0022-prix-estime-cardmarket.md) laissait les Éditions 1 sans estimation : TCGdex
ne donne qu'un prix Cardmarket par carte, le même pour l'Édition 1 et l'illimitée. L'API de
Cardmarket n'accepte plus de nouvelles demandes, et aucune source gratuite trouvée ne donne
un prix Cardmarket français par édition.

TCGdex recopie aussi les prix de TCGplayer (marché américain, en dollars), qui sépare
`1st-edition` et `unlimited`, en holo ou non. Vérifié le 2026-12-27 sur un échantillon
d'environ 140 cartes : les deux prix existent pour toutes les cartes lues de Jungle, Fossile,
Team Rocket et Neo 1 à 3, pour 15 sur 17 de Neo Destiny, et pour aucune du Set de Base.

## Décision

- **Calcul** : prix Cardmarket de la carte (ADR 0022) × (`marketPrice` Édition 1 ÷
  `marketPrice` illimitée), arrondi au centime. Un rapport n'a pas d'unité : aucun taux de
  change. Pyroli (`base2-3`) : 38,64 € × 338,90 / 105,51 = 124,11 €.
- **Pas d'estimation** si l'un des prix manque, si la carte est cotée en holo **et** en
  non-holo, ou si le rapport est **inférieur à 1** (4 cartes de l'échantillon : trop peu de
  ventes pour s'y fier). Le Set de Base reste donc sans prix.
- **Affichage** : toujours précédé de « ≈ » sur les vignettes, la fiche et les cartes du
  Trésor, et la fiche dit d'où il vient. Un total de la fiche qui en contient une l'est aussi.
  Les totaux de la collection, des séries et du Trésor les comptent sans « ≈ ».
- **Pas d'alerte d'écart** ([ADR 0046](0046-alerte-ecart-prix.md)) sur une Édition 1 :
  l'approximation ne doit pas mettre en doute un prix vérifié.
- **Vrai prix** : la saisie du prix d'une Édition 1 ([ADR 0042](0042-saisie-prix-verifie.md))
  propose un lien vers sa page Cardmarket, filtrée sur le français et l'Édition 1, dans un
  nouvel onglet. Le prix saisi remplace l'approximation.
- **Rien de nouveau dans Firestore** : `estimatedPrice` garde sa forme et
  `source: "cardmarket"` ; c'est `variant` qui dit que le prix est approximatif.

## Conséquences

- L'écart américain n'est pas forcément celui des cartes françaises, et la cote Cardmarket
  peut déjà contenir des ventes d'Édition 1 : le résultat est un ordre de grandeur.
- Les Éditions 1 déjà en collection reçoivent leur prix au passage des prix, en une semaine
  au plus ([ADR 0048](0048-grosses-collections.md)) ; la valeur de la collection monte
  d'autant.
- Le lien dépend du format d'adresse de Cardmarket, qui peut changer.
