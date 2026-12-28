# 0056 — Cartes incomplètes : relues chaque jour, images de pokemontcg.io en second secours

- **Statut** : Acceptée
- **Date** : 2026-12-28

## Contexte

Les ADR [0053](0053-prix-approximatif-edition-1.md) et [0054](0054-manques-de-tcgdex.md) donnent un
prix aux Éditions 1 et une image anglaise aux cartes qui n'en ont pas. Relevé en production le
2026-12-28, le lendemain de leur mise en ligne, sur une collection d'environ 1 500 cartes :

- **8 Éditions 1 et 6 images attendaient encore** leur relecture : une version à moins de 1 €
  ou sans prix n'est relue qu'une fois par semaine ([ADR 0048](0048-grosses-collections.md)).
- **53 cartes n'ont d'image dans TCGdex ni en français, ni en anglais** : galeries TG et GG,
  Légendes Brillantes, promos… Sur tout le catalogue français, 1 677 cartes (TCG Pocket compris).

pokemontcg.io (API publique en anglais) a une image pour beaucoup d'entre elles, sous d'autres
identifiants (`sm3.5-33` y est `sm35/33`).

## Décision

- **Relecture** : une version dont une ligne n'a **pas d'image ou pas de prix** est relue à
  chaque passage quotidien. La rotation sur la semaine ne vaut plus que pour les versions
  complètes à moins de 1 €.
- **Images** : française de TCGdex, sinon anglaise de TCGdex, sinon **pokemontcg.io**, avec la
  même mention « Image en anglais ».
- **Table embarquée**, générée par `npm run images-secours` comme les noms du Pokédex
  ([ADR 0051](0051-pokedex.md)) : l'app n'appelle pas l'API de pokemontcg.io, donc ni clé ni
  quota. N'y entre qu'une carte dont le **numéro et le nom anglais** sont les mêmes des deux
  côtés, et dont les deux tailles d'image répondent : 734 cartes.
- `imageUrl` garde l'URL sans taille (`https://images.pokemontcg.io/sm35/33`), complétée à
  l'affichage par `cardImageUrl` (`.png` ou `_hires.png`), comme pour TCGdex. Une image
  française la remplace dès qu'elle existe.
- Le service worker garde ces images hors ligne, avec celles de TCGdex.

## Conséquences

- Une carte sans prix ou sans image nulle part est relue chaque jour pour rien : une lecture
  TCGdex par version, aucune écriture Firestore.
- Un domaine tiers de plus. S'il disparaît, ces cartes redeviennent sans image.
- Images PNG plus lourdes : environ 150 Ko en vignette, contre 15 Ko chez TCGdex.
- La table est à régénérer pour les futures extensions sans image.
- Environ 940 cartes restent sans image : TCG Pocket, kits du dresseur récents, McDonald's
  2013 à 2015, 2017 à 2019 et depuis 2023, promos récentes.
