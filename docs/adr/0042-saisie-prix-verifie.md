# 0042 — Prix vérifié saisi par ligne, sous la version dans le tableau

- **Statut** : Acceptée (place du prix dans le tableau revue par [0044](0044-badge-prix-verifie.md))
- **Date** : 2026-12-25

## Contexte

Le prix estimé vient de Cardmarket (ADR 0022). Il est parfois absent (Édition 1, reverse
non cotée) ou loin du prix réel d'un exemplaire, qui dépend de son état. Le modèle prévoit
un `verifiedPrice { eur, verifiedAt }` saisi à la main, qui prime à l'affichage, et
l'ADR 0036 le place **par ligne** d'exemplaires. La maquette D-02 montrait un seul lien
« Indiquer un autre prix » sous « Elle vaut » ; elle date d'avant les lignes d'exemplaires.

## Décision

- **Où** : dans le tableau des exemplaires de la fiche (choix de l'utilisateur,
  2026-12-25). La case « Version et prix » d'une ligne a deux boutons : la version, et
  dessous son prix (« 12,50 € l'une », suivi de « vérifié » s'il l'est). Toucher le prix
  ouvre le bloc de saisie sous la ligne, comme pour l'état ou la quantité. Le lien de la
  maquette n'est pas repris.
- **Pas de colonne « Prix » à part** : essayée, elle réduisait « Version » et « État » à
  55 px en tablette portrait (contre 95 px).
- **Saisie** : un champ texte au clavier décimal, prérempli avec le prix vérifié. Il
  accepte la virgule ou le point, « € » et les espaces, au plus deux décimales. Un prix
  nul, négatif ou au-delà de 100 000 € est refusé avec un message pour l'enfant
  (`lirePrixSaisi`, `PRIX_VERIFIE_MAX`). `verifiedAt` est l'heure de la saisie.
- **Retrait** : un bouton « Reprendre le prix de Cardmarket (…) » retire le prix vérifié
  (`deleteField`). Il n'apparaît que s'il y a un prix vérifié.
- **Écriture** : par `CollectionRepository.modifier` (`verifiedPrice`, ou `null` pour
  retirer), validée par `preparerModification`. Les règles Firestore ne changent pas.
- Une nouvelle ligne ne recopie pas le prix vérifié de ses sœurs, et changer la version
  d'une ligne le retire (ADR 0036) : il vaut pour un exemplaire dans un état donné.
- Un lecteur voit le prix et la mention « vérifié », sans pouvoir les changer.

## Conséquences

- Chaque ligne d'une même version peut avoir son propre prix : une carte abîmée et une
  carte neuve ne valent pas pareil.
- Une ligne prend deux cibles tactiles en hauteur : le tableau est un peu plus haut.
- Le badge daté (E8-06) et l'alerte d'écart (E8-07) restent à faire ; l'affichage
  « vérifié prime » existait déjà (E8-05).
