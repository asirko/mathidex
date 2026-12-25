# 0023 — Id déterministe des cartes et fusion des doublons confirmée

- **Statut** : Remplacée par [0036](0036-exemplaires-en-lignes.md)
- **Date** : 2026-12-23

## Contexte

Une même carte (même `tcgdexId`, même `variant`) ne doit apparaître qu'une fois dans la
collection, avec sa quantité (E6-03). L'état (`condition`) ne compte pas : deux exemplaires
d'état différent restent une seule ligne. Il faut savoir, avant d'ajouter, si la carte est
déjà là. Les écritures concurrentes (deux appareils qui ajoutent la même carte au même
moment) ne sont pas un cas à traiter : une seule personne ajoute en pratique.

## Décision

- L'id du document est **`<tcgdexId>_<variant>`** (ex. `swsh3-136_holo`), calculé par
  `idCarte`. On lit ce document pour savoir si la carte existe : pas de requête.
- **Pas de fusion silencieuse** : `CollectionRepository.ajouter` crée la carte si elle est
  absente ; si elle est déjà là, il la renvoie (`{ statut: 'dejaPresente', carte }`) **sans
  rien écrire**. L'écran demande alors confirmation à l'enfant (« Tu as déjà cette carte :
  en ajouter une ? ») et appelle `incrementerQuantite`.
- Pas de transaction (pas de concurrence à gérer) : lecture puis écriture simples.
- Un document existant mais illisible n'est pas écrasé : l'ajout est refusé.
- Code : [`collection-repository.ts`](../../src/app/data/cartes/collection-repository.ts).

## Conséquences

- Aucune requête ni index pour trouver un doublon ; l'id est connu sans réseau.
- Changer la variante d'une carte (fiche carte, E6-05) change son id : il faudra supprimer
  le document et en créer un autre (ou fusionner avec la carte de cette variante si elle
  existe déjà).
- Hors ligne (E6-06), la lecture du document doit pouvoir répondre depuis le cache local.
- Aucune carte n'existe encore en production (E4-04 non fait) : pas de migration des
  anciens id aléatoires.
- Les règles Firestore ne vérifient pas que l'id correspond aux champs : c'est le
  repository qui le garantit.
