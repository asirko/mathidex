# 0024 — Invitations par lien, super-admin et gestion des membres par le propriétaire

- **Statut** : Acceptée
- **Date** : 2026-12-23
- **Remplace** : la partie « Gestion » de [0017](0017-collections-et-membres.md) (collections et
  membres créés uniquement à la main) ; complète [0003](0003-liste-blanche-allowedusers.md)
  (la liste blanche peut aussi s'alimenter par invitation)

## Contexte

Avec l'[ADR 0017](0017-collections-et-membres.md), donner accès à quelqu'un demande trois
manipulations dans la console Firebase : document `allowedUsers/{email}`, première connexion
pour obtenir l'uid, puis entrée dans `members`. C'est fastidieux, source d'erreurs (e-mail
en majuscules, uid mal collé, `members` saisi en string au lieu de map) et réservé à qui a
accès à la console.

On veut un **lien d'invitation** qui fasse tout d'un coup : ouvrir le lien, se connecter avec
Google, accepter, et la personne est dans la liste blanche et dans la collection.

Les contraintes ne changent pas ([ADR 0002](0002-firebase-spark-sans-serveur.md)) : plan
Spark, pas de Cloud Functions, donc **toute la sécurité repose sur les règles Firestore** ;
aucune donnée personnelle dans le dépôt.

## Décision

### Rôles

- **Super-admin** : un document `admins/{uid}` (aucun champ), créé **une seule fois à la
  main** dans la console. C'est la dernière manipulation manuelle. Le super-admin peut
  créer une invitation « nouvelle collection » : la personne qui l'accepte en devient
  `owner`.
- **Propriétaire** (`owner` d'une collection) : peut inviter dans **sa** collection en
  `editor` ou en `viewer`, jamais en `owner`. Il voit les membres et peut en retirer.
- Les éditeurs et lecteurs ne peuvent pas inviter.

### Invitation

Document `invitations/{jeton}` :

| Champ | Contenu |
| --- | --- |
| `kind` | `"collection"` (nouvelle collection, créée par le super-admin) ou `"member"` |
| `collectionId` | collection visée ; pour `"collection"`, id tiré au hasard à la création, la collection n'existant pas encore |
| `collectionName` | nom affiché à l'invité, qui ne peut pas encore lire la collection |
| `role` | `"owner"` pour `"collection"`, `"editor"` ou `"viewer"` pour `"member"` |
| `createdBy`, `createdByName`, `createdAt` | auteur (uid, nom affiché) et date |
| `expiresAt` | `createdAt` + 7 jours au plus |
| `usedBy`, `usedAt` | `null` tant qu'elle n'a pas servi |

- Le **jeton** est l'identifiant du document : 32 octets de `crypto.getRandomValues`, en
  base64url. Le connaître, c'est le droit d'entrer : il n'est jamais listable par un
  inconnu.
- **Usage unique, expiration à 7 jours.** Un lien transféré ne fait entrer qu'une seule
  personne, et un lien oublié meurt seul.
- **Pas lié à un e-mail** : on l'envoie par n'importe quelle messagerie sans rien saisir.
  L'usage unique et l'expiration limitent le risque.
- Lien : `https://<domaine>/invitation/<jeton>`. Le jeton est dans le chemin, pas dans une
  requête ; ce n'est pas une donnée personnelle.

### Acceptation

Page `/invitation/:jeton`, accessible à un compte Google connecté **même hors liste
blanche**. Elle affiche « <auteur> t'invite à <rejoindre / créer> la collection <nom> en tant
que <rôle> », puis, sur « Accepter », écrit **en un seul lot atomique** (`writeBatch`) :

1. `invitations/{jeton}` : `usedBy = uid`, `usedAt = request.time` ;
2. `allowedUsers/{e-mail en minuscules}` : `{ invitation: jeton }` (`set`, valable que le
   document existe déjà ou non) ;
3. selon le type :
   - `"member"` : dans `collections/{collectionId}`, ajout de `members.<uid> = role`,
     `memberNames.<uid> = nom affiché Google`, et `lastInvitation = jeton` ;
   - `"collection"` : création de `collections/{collectionId}` avec `name`,
     `members = { <uid>: "owner" }`, `memberNames` et `lastInvitation`.

Ensuite, la collection rejointe devient la collection active ([ADR 0017](0017-collections-et-membres.md)).
Si la personne est déjà membre, la page le dit sans consommer l'invitation.

### Règles Firestore

- `admins/{uid}` : lecture de son propre document seulement (pour afficher la page admin) ;
  aucune écriture.
- `invitations/{jeton}` :
  - `get` : tout compte connecté avec un e-mail vérifié (l'invité n'est pas encore en liste
    blanche) ; `list` : seulement ses propres invitations (`createdBy == uid`) ;
  - `create` : `isAllowed()`, `createdBy == uid`, non utilisée, `expiresAt` dans les 7 jours ;
    `"collection"` réservé au super-admin, `"member"` réservé au `owner` de `collectionId`
    avec `role` parmi `editor`, `viewer` ;
  - `update` : uniquement l'acceptation : avant, `usedBy == null` et non expirée ; après,
    `usedBy == uid`, `usedAt == request.time`, aucun autre champ modifié ;
  - `delete` : son auteur, tant qu'elle n'a pas servi (révocation).
- Les écritures d'acceptation (`allowedUsers`, `collections`) ne sont permises que si
  `getAfter(invitations/{lastInvitation ou invitation})` montre `usedBy == uid` **et**
  `usedAt == request.time` : l'invitation est consommée **dans cette même requête**, ce qui
  interdit de rejouer un jeton déjà utilisé, par exemple pour revenir après avoir été retiré.
  Le rôle, la collection et le type écrits doivent être ceux de l'invitation.
- `collections/{id}` : en plus de l'acceptation, le `owner` peut **retirer** un membre :
  une seule clé supprimée dans `members` (et `memberNames`), jamais la sienne, rien d'autre
  modifié. Toute autre écriture reste interdite.
- `cards` : inchangé.

## Conséquences

- Plus besoin de la console pour faire entrer quelqu'un, sauf pour créer le document
  `admins` du super-admin et son propre `allowedUsers`.
- Les règles deviennent nettement plus complexes : chaque cas (jeton expiré, déjà utilisé,
  rôle ou collection falsifiés, rejeu, `owner` qui se retire lui-même, éditeur qui invite,
  non-admin qui crée une collection…) doit être couvert par les tests des règles avant
  déploiement.
- Le nom affiché Google des membres est stocké dans `memberNames` (Firestore seulement,
  jamais dans le dépôt), pour que le propriétaire sache qui il retire.
- Retirer un membre ne lui retire pas l'accès à l'app : son `allowedUsers` reste, il ne voit
  simplement plus la collection. Couper l'accès à l'app se fait toujours dans la console.
- La garde de route actuelle (« compte non autorisé ») doit laisser passer la page
  d'invitation pour un compte connecté hors liste blanche.
- Les invitations utilisées ou expirées restent en base ; à cette échelle c'est négligeable.
  Leur nettoyage pourra se faire depuis la page admin.
- Changer le rôle d'un membre n'est pas prévu : on le retire et on le réinvite. *Complété
  par l'[ADR 0039](0039-changer-role-membre.md) : le propriétaire passe un membre d'éditeur
  à lecteur ou l'inverse sans le réinviter.*
