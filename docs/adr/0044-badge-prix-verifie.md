# 0044 — Pastille du prix vérifié, tableau des exemplaires selon l'écran

- **Statut** : Acceptée
- **Date** : 2026-12-26

## Contexte

Le prix vérifié d'un exemplaire est saisi par ligne, dans le tableau des exemplaires de la
fiche ([ADR 0042](0042-saisie-prix-verifie.md)). Jusqu'ici, la ligne disait seulement
« vérifié », sans date : on ne voyait pas qu'un prix noté il y a longtemps méritait d'être
revu. Le backlog (E8-06) demande un badge, sa date « en tooltip », et de l'orange au-delà
de 3 mois. Or l'appli sert surtout sur tablette, où il n'y a pas de survol.

Le tableau des exemplaires vivait dans la colonne de droite de la fiche : 95 px pour la
version et le prix en tablette portrait, empilés dans la même case. Y ajouter le badge
allongeait chaque ligne et faisait perdre la lecture en tableau.

## Décision

- **Tableau, tablette (600 px et plus)** : la fiche a deux zones au-dessus du tableau,
  l'image à gauche et les infos sur une seule colonne à droite (aussi en paysage, où elles
  étaient sur deux colonnes). Cette colonne descend au moins jusqu'au bas de la carte : son
  dernier panneau s'allonge. L'image n'est plus collée en haut au défilement. Le tableau
  « Tes exemplaires » passe **dessous, en pleine largeur**, avec une colonne par
  information : Version, Prix, État, Quantité, corbeille. Une ligne par exemplaire. Le
  prix quitte la case de la version (ADR 0042) pour sa propre colonne.
- **Tableau, téléphone (moins de 600 px)** : plus d'en-têtes de colonnes ; chaque
  exemplaire tient sur **deux lignes** (grille CSS sur les cellules du tableau). Ligne 1 :
  version, quantité, corbeille. Ligne 2 : prix et pastille, état à droite. Chaque case
  garde son nom pour les lecteurs d'écran.
- **Où est la pastille** : sur la fiche seulement, **à droite du prix**, pour chaque ligne
  qui a un prix vérifié. Les vignettes de la page collection ne changent pas.
- **Pastille** : une icône ✓ dans un cercle, verte (`--succes`), orange (`--attention`,
  nouveau jeton du thème) quand le prix est ancien. Une première version mettait un badge
  « vérifié » sur sa propre ligne, sous le prix : la colonne s'allongeait et on perdait la
  lecture en tableau. La pastille ne prend aucune hauteur. C'est un bouton à part, à côté
  du bouton du prix (un bouton ne peut pas en contenir un autre). Elle fait 40 px de large
  et toute la hauteur de la ligne du prix (`--cible`) ; son nom pour les lecteurs d'écran
  est « Prix vérifié, voir la date ».
- **Date** : toucher la pastille ouvre une bulle « Prix vérifié le 3 mars 2026. », complétée
  par « Il a plus de 3 mois : regarde s'il a changé. » quand il est ancien. La bulle est un
  `popover` natif ouvert par `popovertarget` : toucher ailleurs ou Échap la ferme, sans
  composant ni JavaScript. Elle se place sous la pastille par positionnement d'ancre
  (`position-area`) ; un navigateur qui ne le connaît pas la centre à l'écran.
- **Ancien** : au-delà de 3 mois **de calendrier**, jours du calendrier local. Vérifié le
  10 mars, il devient orange le 11 juin ; un jour sans équivalent prend le dernier jour du
  mois (30 novembre → fin février). Fonction pure `prixVerifieAncien`.
- Les lecteurs (rôle `viewer`) voient et touchent aussi la pastille : elle ne modifie rien.

## Conséquences

- La date est à un toucher, sans encombrer le tableau.
- Deux mises en page du même tableau à tenir, réglées en CSS seulement : un seul
  gabarit HTML, un seul jeu de tests.
- Un geste de plus pour lire la date : c'est le choix fait plutôt que de l'écrire dans la
  case.
- La pastille seule ne dit pas « vérifié » en toutes lettres : la bulle le dit.
- L'ancienneté se calcule à l'ouverture de la fiche : elle ne change pas si la fiche reste
  ouverte à minuit.
- Rien ne change dans Firestore ni dans les règles.
