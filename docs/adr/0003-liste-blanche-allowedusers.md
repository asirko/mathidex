# 0003 — Accès limité par une liste blanche `allowedUsers` dans Firestore

- **Statut** : Acceptée (dernier point remplacé par [0017](0017-collections-et-membres.md), complétée par [0024](0024-invitations-par-lien.md))
- **Date** : 2026-12-17

## Contexte

Le dépôt et l'URL sont publics : sans restriction, n'importe qui pourrait se connecter avec
Google et consommer le quota gratuit de Firestore. L'app ne sert qu'à une famille (le neveu,
éventuellement ses parents).

Mettre les e-mails autorisés directement dans `firestore.rules` les publierait sur GitHub.

## Décision

- Les règles vérifient l'existence du document `allowedUsers/{email}` (e-mail du jeton
  Google, en minuscules, `email_verified == true`).
- Ces documents sont créés **à la main dans la console Firebase**. Aucun client ne peut les
  lire ni les écrire.
- Un utilisateur autorisé ne lit et n'écrit que `users/{son uid}/**`.

## Conséquences

- Aucune donnée personnelle dans le dépôt.
- Ajouter quelqu'un = créer un document dans la console, sans redéploiement.
- Chaque requête coûte une lecture supplémentaire (`exists()`), négligeable ici.
