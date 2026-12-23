# 0017 — Collections partagées : membres et rôles

- **Statut** : Acceptée (partie « Gestion » remplacée par [0024](0024-invitations-par-lien.md))
- **Date** : 2026-12-20
- **Remplace** : [0012](0012-collection-partagee.md), et le dernier point de [0003](0003-liste-blanche-allowedusers.md)

## Contexte

L'[ADR 0012](0012-collection-partagee.md) rattachait un parent à **une seule** collection
avec un champ `collectionUid` dans son document `allowedUsers`, en lecture et écriture.
Il ne couvrait pas les cas suivants :

- des parents qui ont deux enfants, avec chacun sa collection ;
- des proches (grands-parents…) qui veulent seulement regarder ;
- un parent non collectionneur qui ajoute par erreur des cartes dans « sa » collection
  au lieu de celle de l'enfant.

Les contraintes ne changent pas : plan Spark, pas de Cloud Functions, donc toute la
sécurité repose sur les règles Firestore ; aucune donnée personnelle dans le dépôt.

## Décision

### Modèle

```
allowedUsers/{email}                      inchangé : porte d'entrée de l'app (ADR 0003)
collections/{collectionId}                name: "Mathis"
                                          members: { <uid>: "owner" | "editor" | "viewer" }
collections/{collectionId}/cards/{docId}  les cartes (remplace users/{uid}/cards)
```

- Une collection a un nom (affiché dans l'app) et une table `members` qui associe un uid
  à un rôle :
  - `owner` : le collectionneur. Il est forcément éditeur de sa collection. Un seul
    `owner` par collection, par convention.
  - `editor` : peut consulter, ajouter, modifier et supprimer des cartes.
  - `viewer` : peut seulement consulter.
- Les rôles sont en anglais dans les données. L'interface affiche « Propriétaire »,
  « Éditeur », « Lecteur ».
- Une personne peut être membre de plusieurs collections, avec un rôle différent dans
  chacune. Une personne sans rôle `owner` n'a pas de collection à elle.
- L'identifiant de la collection est libre (id automatique de la console, ou lisible) :
  les droits passent par les uid.

### Gestion

- Collections et membres sont créés et modifiés **à la main dans la console Firebase**,
  comme la liste blanche. Aucun écran d'administration, aucune invitation depuis l'app.
- Retirer quelqu'un d'une collection : supprimer son entrée dans `members`. Lui couper
  l'accès à l'app : supprimer son document `allowedUsers`.

### Règles Firestore

- Toute lecture ou écriture exige d'être dans la liste blanche (`isAllowed()`, ADR 0003).
- `collections/{id}` : lisible par ses membres, quel que soit le rôle ; aucune écriture
  côté client.
- `collections/{id}/cards/**` : lecture pour tout membre ; écriture pour `owner` et
  `editor` (`get()` sur le document de la collection).
- `allowedUsers` reste inaccessible aux clients.
- L'app retrouve ses collections par une requête sur `members.<son uid>` ; les règles
  doivent l'accepter (vérifié par les tests des règles).

### Collection ouverte à la connexion

1. Celle dont la personne est `owner`, s'il y en a une ;
2. sinon, sa seule collection ;
3. sinon, un écran de choix. On peut ensuite changer de collection depuis l'en-tête.

Sans aucune collection : message « Aucune collection pour l'instant ».

Mise en œuvre (E4-06) : le choix est retenu dans le navigateur pour cet utilisateur, pour
le rouvrir après un rechargement ou hors ligne, et oublié à la déconnexion : une nouvelle
connexion suit de nouveau la règle ci-dessus.

Quand la collection ouverte n'est pas la sienne, un bandeau bien visible le dit :
« Tu modifies la collection de Mathis » (`editor`) ou « Tu regardes la collection de
Mathis » (`viewer`). Un lecteur ne voit ni bouton d'ajout ni bouton de suppression.

## Conséquences

- Plus de champ `collectionUid` : l'ADR 0012 est remplacé.
- Le chemin des cartes change (`collections/{id}/cards` au lieu de `users/{uid}/cards`).
  Aucune carte n'était encore stockée : pas de migration.
- Créer la collection d'un nouvel enfant demande de récupérer son uid dans la console
  (onglet Authentication), après sa première connexion.
- Chaque accès à une carte coûte une lecture de plus (`get()` de la collection), en plus
  de l'`exists()` de la liste blanche : négligeable à cette échelle.
- Les tests des règles couvrent : lecture et écriture par `owner` et `editor`, lecture
  seule pour `viewer`, refus pour un non-membre et pour un membre hors liste blanche,
  aucune écriture sur `collections/{id}` ni sur `allowedUsers`, requête « mes
  collections ».
