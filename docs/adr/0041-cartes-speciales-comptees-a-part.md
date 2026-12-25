# 0041 — Cartes spéciales des séries : toutes affichées, comptées à part

- **Statut** : Acceptée
- **Date** : 2026-12-25

## Contexte

Une extension imprime un total sur ses cartes (« 006/165 » dans 151) mais en contient
davantage : les cartes « secrètes » ou spéciales, numérotées après ce total (« 199/165 »),
ou avec un préfixe (« TG05 »). TCGdex les distingue : `cardCount.official` (165) est le
total imprimé, `cardCount.total` (207) les compte toutes, et `set.cards` les liste toutes.

Depuis E6-07, la vue « séries » ne compte que les cartes officielles et ne montre une
carte spéciale que si elle est possédée. Les statistiques sont donc incomplètes : on ne
sait pas combien de spéciales manquent, ni lesquelles.

Deux façons de les compter :

1. **Un seul total** (« 123 / 207 ») : simple, mais une série devient presque impossible à
   compléter pour un enfant, et le total ne correspond plus au « 165 » imprimé.
2. **Deux compteurs** : la progression principale reste sur les officielles, les
   spéciales ont leur propre compteur (ce que les collectionneurs appellent le « master
   set » quand tout est réuni).

## Décision

Deux compteurs (option 2) :

- La **progression principale** (barre, « Il te manque… », cumul des blocs, tri des
  extensions) reste calculée sur les cartes officielles, comme avant.
- Une **progression des spéciales** (`speciales: Progression`) s'y ajoute, pour une
  extension dont le nombre officiel est connu (sinon toutes ses cartes comptent comme
  officielles et elle n'a pas de spéciales).
  - Liste des séries : total = `cardCount.total − cardCount.official` (pas de `set.cards`
    dans le résumé).
  - Page d'une série : total = nombre de spéciales de `set.cards` (plus une carte possédée
    absente de cette liste).
- Les deux compteurs s'affichent **au même format**, sans autre différence que leur
  libellé (« Cartes », « Cartes spéciales ») : une ligne chacun avec « n / N », une barre
  de même taille et de même couleur (or quand c'est complet), et « Il t'en manque … » sur
  la page d'une série. Choix de l'utilisateur : séparer les spéciales, sans trop les
  distinguer.
- La grille « Cartes spéciales » montre **toutes** les spéciales, les manquantes en « ? »
  comme les officielles manquantes ; les filtres « Il me manque » et « Celles que j'ai »
  s'appliquent aux deux grilles.
- Quand officielles et spéciales sont toutes réunies, le message devient « Tout réuni,
  même les cartes spéciales ».

Les galeries (Galerie de Dresseurs `swsh9tg`, Galerie Galaroise `swsh12.5gg`…) sont des
extensions à part chez TCGdex : elles gardent leur propre ligne et ne sont pas des
spéciales de l'extension mère.

## Conséquences

- Rien de plus à télécharger : `set.cards` et `cardCount` sont déjà lus.
- Une extension dont `cardCount.total` est faux chez TCGdex aura un total de spéciales
  faux dans la liste ; la page de la série, qui compte `set.cards`, reste juste.
- Le cumul d'un bloc n'inclut pas les spéciales : un bloc « complet » peut encore avoir
  des spéciales manquantes, visibles extension par extension.
