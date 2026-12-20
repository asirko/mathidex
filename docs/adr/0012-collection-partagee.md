# 0012 — Collection partagée : rattacher un compte à la collection de Mathis

- **Statut** : Remplacée par [0017](0017-collections-et-membres.md)
- **Date** : 2026-12-17

## Contexte

Mathis est pour l'instant le seul collectionneur. Ses parents l'aident parfois, depuis
leur téléphone et avec **leur propre compte Google**. Avec [0003](0003-liste-blanche-allowedusers.md),
chaque compte ne voit que `users/{son uid}/**` : un parent verrait une collection vide.

On veut la solution la plus simple, sans écran d'administration ; le rattachement se fait
à la main dans la console Firebase.

## Décision

- Le document `allowedUsers/{email}` d'un parent reçoit un champ facultatif
  `collectionUid` : l'uid de Mathis.
- Règles Firestore :
  - accès en **lecture et écriture** à `users/{uid}/**` si `uid` est l'uid de la personne
    connectée, **ou** si son document `allowedUsers` a `collectionUid == uid` ;
  - chaque personne autorisée peut **lire son propre** document `allowedUsers`
    (`allowedUsers/{son e-mail}`) ; aucune écriture côté client, aucun autre document lisible.
- Application : à la connexion, elle lit `allowedUsers/{e-mail}`. Si `collectionUid` est
  présent, elle ouvre cette collection ; sinon celle de l'utilisateur connecté.

## Conséquences

- Rien ne change pour Mathis. Rattacher un parent = ajouter un champ dans la console.
- Une lecture de plus par requête protégée (`get()` sur `allowedUsers`), négligeable ici.
- Le modèle reste valable si d'autres collectionneurs arrivent : chacun a sa collection,
  et un proche peut y être rattaché de la même façon.
- Un compte rattaché ne voit **que** la collection de rattachement (pas la sienne en
  plus). Si un jour il faut plusieurs collections par compte, un nouvel ADR remplacera
  celui-ci.
- Les tests des règles (`tests/rules/`) couvrent : parent rattaché (lecture/écriture OK),
  parent rattaché à un autre uid (refus), lecture de son propre `allowedUsers` (OK), d'un
  autre (refus), écriture dans `allowedUsers` (refus).
