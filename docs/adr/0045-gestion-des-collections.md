# 0045 — Gestion des collections : création réservée, renommer, quitter, supprimer

- **Statut** : Acceptée
- **Date** : 2026-12-26
- **Remplace** : [0043](0043-transfert-de-propriete.md)
- **Complète** : [0017](0017-collections-et-membres.md) et [0024](0024-invitations-par-lien.md)

## Contexte

Les collections se créent par une invitation « nouvelle collection » du super-admin
([ADR 0024](0024-invitations-par-lien.md)). Le reste de leur vie n'a pas d'écran : on ne
peut ni renommer une collection, ni la quitter quand on y est éditeur ou lecteur, ni la
supprimer. L'écran de choix (`/collections`) n'apparaît qu'avec plusieurs collections.

L'app pourrait un jour être proposée à d'autres familles, contre paiement. Le plan Spark
n'a pas de Cloud Functions : l'app ne peut pas vérifier un paiement, et seules les règles
Firestore font respecter un droit. Une collection est ce qu'on vendrait. Il ne faut donc
pas qu'un utilisateur puisse en fabriquer, ni en donner, sans passer par le super-admin.
Le transfert de propriété ([ADR 0043](0043-transfert-de-propriete.md)) le permettait :
créer une collection puis la donner, autant de fois que voulu, dès qu'on en a eu une.

## Décision

### Création et propriété

- **Seul le super-admin fait naître une collection**, toujours par une invitation
  « nouvelle collection » (inchangé, ADR 0024). Aucun quota ni crédit : le lien est le droit.
- Le super-admin peut créer **sa propre** collection sans lien à ouvrir : il crée
  l'invitation puis l'accepte aussitôt (E4-13). Les règles n'ont pas de cas particulier :
  il est déjà en liste blanche et l'acceptation réécrit son document `allowedUsers`.
- **Le transfert de propriété est retiré** (règle `transfersOwnership`, action de la page
  « Membres »). Le propriétaire d'une collection le reste jusqu'à sa suppression ; un
  changement de propriétaire passe par le super-admin, dans la console.

### Renommer

- Le `owner` seul change `name` : rien d'autre ne change, le nom fait 1 à 100 caractères
  (règle `renames`).
- Les invitations en attente gardent l'ancien nom (copie à la création) : seul l'affichage
  de la page d'invitation en dépend.

### Quitter

- Un `editor` ou un `viewer` retire sa propre entrée de `members` (et de `memberNames`),
  rien d'autre (règle `leaves`). Le `owner` ne quitte pas sa collection : il la supprime.

### Supprimer

- Le `owner` supprime la collection (`allow delete`). Firestore ne supprime pas les
  sous-collections : l'app efface d'abord les cartes, par lots de 500 écritures, puis la
  collection dans le dernier lot. Dans un lot, `get()` voit l'état d'avant : les cartes du
  dernier lot restent supprimables alors que la collection disparaît avec elles.
- Les invitations en attente de la collection, créées par le `owner`, sont révoquées dans
  les mêmes lots. Une invitation « member » d'une collection supprimée ne pourrait de toute
  façon plus servir (l'acceptation met à jour une collection qui n'existe plus).
- Une suppression interrompue (réseau) laisse une collection plus petite mais valide : la
  relancer termine le travail.
- Confirmation forte : le propriétaire **retape le nom** de la collection. C'est irréversible.

### Écran « Mes collections »

- `/collections` devient « Mes collections » : on y ouvre une collection, et selon son rôle
  on la renomme, la supprime (`owner`) ou la quitte (`editor`, `viewer`). Le super-admin y
  crée sa propre collection.
- Il est accessible depuis le menu du compte, même avec une seule collection.

## Conséquences

- Le nombre de collections reste sous le contrôle du super-admin : vendre une collection
  revient à envoyer un lien « nouvelle collection ». Une offre automatique (paiement en
  ligne) demanderait un serveur, donc le plan Blaze.
- Un propriétaire qui veut passer la main doit le demander au super-admin.
- La suppression écrit autant de fois qu'il y a de cartes : une collection de quelques
  milliers de cartes reste loin des 20 000 écritures quotidiennes du plan Spark.
- Une collection supprimée disparaît pour tous ses membres ; leur collection retenue
  ([ADR 0038](0038-demarrage-rapide-et-hors-ligne.md)) est oubliée à la relecture de la liste.
