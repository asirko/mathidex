# 0025 — Rafraîchissement des prix estimés côté client, une fois par jour

- **Statut** : Acceptée
- **Date** : 2026-12-23

## Contexte

Les prix Cardmarket bougent (ADR 0022) : l'`estimatedPrice` d'une carte doit être relu
régulièrement et alimenter `priceHistory` (ADR 0004). Sur Spark, pas de Cloud Functions ni de
tâche planifiée (ADR 0002) : le rafraîchissement tourne dans l'app. Une collection peut être
ouverte sur plusieurs tablettes, par plusieurs membres ; le quota gratuit de Firestore est de
20 000 écritures par jour.

## Décision

- **Quand** : à l'ouverture de la coquille, quand une collection modifiable devient active,
  et au retour sur l'app (`visibilitychange`), la tablette restant souvent ouverte des jours.
- **Au plus une fois par jour** (jour du calendrier local de la tablette), à deux niveaux :
  - par **appareil et collection** : date du dernier passage complet dans `localStorage`
    (`mathidex.prixRafraichis.<collectionId>`), retenue seulement si le passage a abouti
    sans échec ;
  - par **carte** : seules les cartes dont `estimatedPrice.fetchedAt` n'est pas d'aujourd'hui
    sont relues ; une carte relue le jour même sur un autre appareil est sautée.
- **Qui écrit** : seuls `owner` et `editor`. Un lecteur (`viewer`) ne lance rien.
- **Écriture** : `estimatedPrice` remplacé par la nouvelle lecture (y compris `null` si
  Cardmarket n'a plus de prix), `priceHistory` complété selon l'ADR 0004. Rien n'est écrit
  pour une carte sans prix ni avant ni maintenant. Une écriture par carte relue au plus.
- Hors ligne (`navigator.onLine` faux), rien n'est lancé. Si la collection active change
  pendant le passage, il s'arrête (le repository refuse d'écrire dans une autre collection).
- Lectures TCGdex une par une, via le cache IndexedDB (durée de vie d'une carte : 1 jour).
- Code : décisions en fonctions pures dans
  [`rafraichissement-prix.ts`](../../src/app/data/prix/rafraichissement-prix.ts), écritures dans
  [`rafraichissement-prix.service.ts`](../../src/app/data/prix/rafraichissement-prix.service.ts).

## Conséquences

- Coût borné : au plus une écriture par carte et par jour pour toute la collection, quel
  que soit le nombre d'appareils.
- Une collection que personne n'ouvre n'est pas rafraîchie : son historique a des trous.
- Une carte sans prix Cardmarket (Édition 1…) est relue à chaque premier passage du jour,
  sans écriture.
- Le cache TCGdex d'un jour peut retarder un prix d'au plus 24 h : acceptable pour une
  estimation.
