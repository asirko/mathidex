# 0043 — Transfert de propriété d'une collection par son propriétaire

- **Statut** : Remplacée par [0045](0045-gestion-des-collections.md)
- **Date** : 2026-12-25
- **Complète** : [0024](0024-invitations-par-lien.md) et [0039](0039-changer-role-membre.md)

## Contexte

Une collection a un seul `owner`, seul à gérer les membres. Rien ne permettait de passer la
main (un parent qui laisse la gestion à l'autre, un enfant devenu grand) sans retoucher
`members` à la main dans la console.

## Décision

- **Seul le propriétaire** transfère, depuis la page « Membres » de sa collection, à un
  membre existant (éditeur ou lecteur). Le super-admin n'a pas de droit particulier : il
  faudrait lui ouvrir la lecture de toutes les collections. Si le propriétaire n'est plus
  là, on corrige à la main dans la console.
- **En une seule écriture** sur `collections/{id}` : `members.<nouveau> = "owner"` et
  `members.<ancien> = "editor"`. Il y a toujours exactement un `owner`.
- **Confirmation en deux temps**, comme le retrait d'un membre : « Donner la collection… »,
  puis un message qui dit ce qui va se passer et ne se défait pas seul (« X deviendra
  propriétaire. Tu deviendras éditeur et ne pourras plus gérer les membres. ») avec
  « Donner » et « Garder ».
- Règle Firestore `transfersOwnership()` : `isAllowed()`, auteur `owner`, seule la clé
  `members` touchée, exactement deux clés changées dont la sienne, aucune ajoutée ni
  retirée, la sienne passe à `editor`, valeurs parmi les trois rôles, et **même nombre de
  `owner` avant et après** : l'autre clé changée devient donc `owner`.
- Après le transfert, l'app relit les collections (le rôle passe à `editor`) et revient à
  la collection : la page « Membres » n'est plus accessible à l'ancien propriétaire.

## Conséquences

- L'ancien propriétaire ne peut pas revenir en arrière seul : le nouveau doit lui rendre la
  collection.
- Les invitations en attente créées par l'ancien propriétaire restent valables : leur
  création a été contrôlée quand il était `owner`, et l'acceptation ne vérifie que
  l'invitation. Le nouveau propriétaire ne les voit pas (on ne liste que les siennes) ;
  l'ancien peut toujours les révoquer.
- Une règle de plus sur `collections`, couverte par les tests des règles.
