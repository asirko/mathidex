# Banc de volumétrie

Mesure ce que coûte une grosse collection : ouverture de l'écran Collection et passage
quotidien des prix (E8-03). Lancé à la demande, jamais en CI.

## Outils

- `npm run perf` : logique pure en Node (conversion des documents, calculs de l'écran
  Collection, maquette du Trésor) pour 1 000 à 30 000 lignes. `VOLUMES=1000,5000` pour
  choisir. Résultat dans `perf/resultats/logique.json`.
- `npm run perf:remplir -- <N>` : crée `collections/vol-<N>` dans l'émulateur (Propriétaire
  Test : owner), avec de vraies cartes TCGdex. Après `npm run emulators` et
  `npm run emulators:seed`.
- Mesure dans le navigateur (à la main, Chrome DevTools) : retenir la collection
  `vol-<N>` dans `localStorage` (`mathidex.collectionActive.test-proprietaire`), poser
  `mathidex.cartesRelues.vol-<N>` à maintenant pour ne pas lancer le passage, recharger
  avec un `PerformanceObserver` `longtask`. Pour le passage, mettre de fausses fiches TCGdex
  dans le cache IndexedDB `mathidex-cache` (aucun appel à TCGdex) et retirer la clé.

## Limites de l'émulateur

- Une écoute de **plus de 10 000 documents échoue** (« too many pending messages in the
  back channel (10001) ») : l'écran affiche alors « Aucune carte pour l'instant » au lieu
  d'une erreur. Mesures navigateur faites jusqu'à 9 000 lignes, au-delà extrapolées.
- Une écriture prend **environ 2 s** quand une écoute de 1 000 documents est ouverte : le
  rythme côté serveur ne veut rien dire. On mesure le côté tablette (écritures locales et
  instantanés qu'elles déclenchent).
- Serveur de dev (`ng serve`, mode développement) : un build de production serait un peu
  plus rapide.

## Résultats du 26/12/2026 (PC de dev ; « tablette » = processeur ralenti ×4)

Logique pure en Node, par instantané (conversion + calculs de l'écran Collection) :

| Lignes | Conversion | Écran Collection | Trésor (maquette) | Données |
| ---: | ---: | ---: | ---: | ---: |
| 1 000 | 3 ms | 5 ms | 6 ms | 1,6 Mo |
| 5 000 | 13 ms | 26 ms | 20 ms | 8 Mo |
| 10 000 | 24 ms | 64 ms | 56 ms | 16 Mo |
| 20 000 | 39 ms | 143 ms | 146 ms | 32 Mo |
| 30 000 | 76 ms | 221 ms | 198 ms | 48 Mo |

Ouverture de l'écran Collection (navigateur) :

| Lignes | Cartes affichées | Grille visible | Plus long blocage | Nœuds DOM | Tas JS |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 000 | 477 | 2,0 s | 0,2 s | 4 600 | 88 Mo |
| 5 000 | 2 431 | 5,6 s | 0,9 s | 23 000 | 145 Mo |
| 9 000, premier chargement | 4 402 | 10,2 s | 1,4 s | 42 000 | 166 Mo |
| 9 000, depuis le cache | 4 402 | 2,7 s | 1,0 s | 42 000 | 441 Mo |
| 9 000, depuis le cache, tablette | 4 402 | **20,4 s** | **10,2 s** | 42 000 | 435 Mo |

Passage quotidien des prix sur 5 000 lignes (chaque écriture relance un instantané complet) :

| | Rythme | Fil principal bloqué | Durée projetée du passage |
| --- | ---: | ---: | ---: |
| PC | ≈ 4,9 lignes/s | 68 % du temps | ≈ 17 min |
| Tablette | ≈ 0,9 ligne/s | **98 % du temps** | **≈ 1 h 40** |

Le coût d'une écriture croît avec la taille de la collection : le passage croît comme N².
Projection pour la tablette : 1 000 lignes ≈ 4 min, 10 000 ≈ 6 h, 15 000 ≈ 14 h,
20 000 ≈ 26 h (le passage ne finit jamais dans la journée).

## Après E10-02 à E10-06 (26/12/2026, tablette = processeur ×4)

Même collection de 5 000 lignes, fausses fiches TCGdex dont le prix change pour presque
toutes les cartes (pire cas : en vrai, seule une partie franchit 5 % et 0,10 €). La rotation
laisse 3 355 lignes à écrire ce jour-là.

| Lots | Durée du passage (côté tablette) | Fil principal bloqué | Plus long blocage |
| --- | ---: | ---: | ---: |
| 1 ligne (avant) | ≈ 1 h 40 projeté pour 5 000 lignes | 98 % | 1,2 s |
| 500 lignes | ≈ 67 s par lot | ≈ 90 % | **≈ 60 s** |
| 50 lignes (retenu) | **≈ 4 min 20** pour 3 355 lignes | 80 % | 3,2 s |

Un lot de 500 lignes fige la tablette une minute : avec le cache persistant, le SDK
Firestore range dans IndexedDB l'objet du lot entier une fois par écriture (coût en k²,
vu dans une trace de performance). Le reste du coût d'un lot, c'est l'instantané complet
qu'il déclenche (conversion, écran Collection) : E10-01, E10-07 et le `docChanges()`
incrémental (E11-02) s'y attaquent.

## Après E10-01 et E10-07 (26/12/2026)

Ouverture de l'écran Collection, 9 000 lignes, depuis le cache :

| | Avant | Après |
| --- | ---: | ---: |
| Éléments dans la page | 42 000 | **385** |
| Tas JS | 441 Mo | **150 Mo** |
| Grille visible (PC) | 2,7 s | 2,7 s |
| Plus long blocage (PC) | 1,0 s | 0,7 s |
| Grille visible (tablette ×4) | 20 s | 23 s |

Sur la tablette simulée, l'ouverture ne gagne rien : une trace montre que le code de
l'appli n'y pèse plus qu'environ 0,7 s. Le reste vient du SDK Firestore, qui relit les
9 000 documents du cache et les trie, et de l'émulateur, qui renvoie toute la collection
au lieu des seuls changements. C'est la cible de la synchronisation par différence
(ADR 0049, E11-09). Le défilement reste fluide : une soixantaine de vignettes dessinées.

## Après E10-08, E11-02 et E11-03 (26/12/2026, banc logique)

`npm run perf`, médianes sur le PC de dev. `lotMs` : un lot de 50 lignes changées
appliqué aux lignes déjà converties, ce que coûte désormais une écriture du passage des
prix, au lieu de `copieDocsMs + conversionMs` (toute la collection relue et reconvertie).

| Lignes | Écran avant | Écran après | Liste reconvertie | Lot de 50 |
| ---: | ---: | ---: | ---: | ---: |
| 5 000 | 26 ms | 28 ms | 288 ms | 2,4 ms |
| 10 000 | 64 ms | 52 ms | 548 ms | 3,4 ms |
| 15 000 | 99 ms | 81 ms | 868 ms | 4,0 ms |
| 30 000 | 221 ms | 213 ms | 1 815 ms | 9,2 ms |

L'écran gagne environ 20 % à 10 000 et 15 000 lignes (un regroupement de moins), au bruit
de mesure près. Le vrai gain est la conversion : une écriture ne fait plus relire ni
reconvertir toute la collection, seulement ses lignes. Reste par écriture le recalcul de
l'écran, et côté SDK la mise à jour de son cache, que ce banc ne voit pas. À mesurer au
navigateur avec E10-09.

## Après E11-09 : synchronisation par différence (26/12/2026, émulateur, PC)

Collection de 5 000 lignes, ouverture de l'écran Collection, passage des prix arrêté pendant
la mesure. « Messages » : compteur `AID` du canal d'écoute Firestore, soit à peu près un
message par document envoyé par le serveur (les lectures facturées en production).

| Ouverture | Messages | Grille visible | Confirmée par le serveur |
| --- | ---: | ---: | ---: |
| Complète (appareil neuf, ou repère de plus de 30 jours) | ≈ 5 020 | 19 à 27 s | 19 s |
| Par différence | **≈ 13** | **3,8 s** | **7,7 s** |

Une modification faite ailleurs arrive en direct, et une modification faite pendant que
l'appli était fermée arrive à la réouverture, après l'affichage du cache.

L'émulateur limite un canal à 10 000 messages en attente : un passage des prix inachevé, dont
les milliers d'écritures restent en file dans le cache du navigateur, peut le saturer et
couper l'écoute. C'est une limite de l'émulateur, pas de la production.

## Après E11-01 : écran Séries (27/12/2026, banc logique, PC)

Liste des séries, filtre « Toutes », 200 extensions (celles de la collection, complétées
par des extensions vides) :

| Lignes | Avant (chaque extension relit la collection) | Après (lignes rangées par extension) |
| ---: | ---: | ---: |
| 5 000 | 38 ms | 4 ms |
| 10 000 | 115 ms | 9 ms |
| 15 000 | 245 ms | 17 ms |
| 30 000 | 607 ms | 32 ms |

Recalculée à chaque liste reçue tant que l'écran est ouvert, donc à chaque lot du passage
des prix. Sur tablette (×4), de l'ordre de 0,5 s → 35 ms à 10 000 lignes.

## E10-09 : bilan sur tablette simulée (26/12/2026, 9 000 lignes, processeur ×4)

Émulateur, serveur de dev, toutes les tâches E10 et E11 en place. Objectifs de l'ADR 0048 :
grille visible en moins de 3 s, aucune tâche de plus de 200 ms pendant le passage des prix.

| | Avant E10 | Après E10 et E11 | Objectif |
| --- | ---: | ---: | ---: |
| Grille visible, depuis le cache | 20 à 23 s | **6,0 s** | < 3 s |
| Plus long blocage à l'ouverture | 10 à 16 s | 1,6 s | — |
| Éléments dans la page | 42 000 | 393 | — |
| Passage des prix, pire cas (5 000 lignes réécrites) | ≈ 1 h 40 | **≈ 75 s** d'écritures locales | — |
| Plus longue tâche pendant le passage | 3,2 s | **0,58 s** | < 200 ms |
| Tâches de plus de 200 ms pendant le passage | — | 122 | 0 |

Objectifs **non atteints**, mais ce qui reste est dans le SDK Firestore, plus dans l'appli :

- **Ouverture** (trace) : environ 1,5 s de démarrage de l'appli, 1,8 s de démarrage de
  Firebase et du SDK, puis 1,4 s de lecture des 9 000 documents dans IndexedDB, 0,7 s de
  tri par le SDK et 0,5 s de conversion des dates (`d.data()`, historiques compris). Le code
  de l'appli pèse environ 0,5 s. Après la grille, le SDK reparcourt tout le cache une
  seconde fois (1,5 s) pour calculer localement la requête par différence, nouvelle à
  chaque ouverture puisque le repère change.
- **Passage des prix** : pendant les accusés du serveur, tout le temps est dans le SDK
  (file d'écritures, IndexedDB). Les lots de 50 gardent un coût k² côté SDK (ADR 0048).
  L'émulateur, à environ 2 s par écriture, étire beaucoup cette phase.

Pistes, non engagées :

1. Afficher d'abord une copie compacte de la liste gardée par l'appli (IndexedDB), avant
   que le SDK n'ait relu son cache : la seule qui vise vraiment les 3 s ; décision
   d'architecture (ADR).
2. Index locaux du SDK (`enablePersistentCacheIndexAutoCreation`) contre le second
   parcours : ils ne se remplissent que par 50 documents par minute, effet lent à venir.
3. Lots plus petits que 50 dans le passage des prix : moins de coût par tâche, plus de
   tâches ; à mesurer sur un émulateur et un navigateur propres.
