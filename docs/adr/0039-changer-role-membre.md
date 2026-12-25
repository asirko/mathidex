# 0039 — Changer le rôle d'un membre sans le réinviter

- **Statut** : Acceptée
- **Date** : 2026-12-25
- **Complète** : [0024](0024-invitations-par-lien.md), qui disait « Changer le rôle d'un
  membre n'est pas prévu : on le retire et on le réinvite »

## Contexte

Pour faire passer un membre de lecteur à éditeur, le propriétaire devait le retirer, créer
une invitation, la lui envoyer et attendre qu'il l'accepte. C'est lourd pour un simple
réglage, et le membre perd l'accès à la collection entre-temps.

## Décision

- Le **propriétaire** (`owner`) peut changer le rôle d'un autre membre entre `editor` et
  `viewer`, depuis la page « Membres ».
- **Jamais vers ni depuis `owner`** : ni promotion en propriétaire (c'est le transfert de
  propriété, tâche E4-14, qui aura son propre ADR), ni changement de son propre rôle.
- **Une seule écriture** sur `collections/{id}` : `members.<uid>` passe d'une valeur à
  l'autre (`FieldPath`, l'uid restant un seul segment).
- Règle Firestore `changesOneRole()` : `isAllowed()`, auteur `owner`, seule la clé
  `members` touchée, exactement une clé changée, aucune ajoutée ni retirée, valeurs parmi
  `owner`, `editor`, `viewer`, et **même nombre de `owner` avant et après**. Les règles
  ne savent pas lire la valeur d'une clé tirée d'un ensemble (`changedKeys()` n'a pas de
  `toList()`) : compter les `owner` suffit, puisqu'une seule clé change, à exclure toute
  promotion, toute rétrogradation d'un `owner` et le changement de son propre rôle.
  `memberNames`, `name` et `lastInvitation` restent intacts.
- Pas de confirmation : le changement est immédiat et se défait d'un geste.

## Conséquences

- Le membre garde son accès sans interruption ; son nouveau rôle vaut à sa prochaine
  lecture de la collection (les boutons d'édition apparaissent ou disparaissent).
- Une règle de plus sur `collections`, couverte par les tests des règles.
- Le transfert de propriété (E4-14) reste à décider à part.
