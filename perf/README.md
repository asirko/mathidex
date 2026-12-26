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
