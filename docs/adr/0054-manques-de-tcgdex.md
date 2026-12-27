# 0054 — Manques de TCGdex : toutes les versions permises, image anglaise en secours

- **Statut** : Acceptée
- **Date** : 2026-12-27

## Contexte

Les données françaises de TCGdex ([ADR 0007](0007-tcgdex-direct-cache-indexeddb.md)) sont incomplètes. Mesuré le
2026-12-27 :

- **Versions** : dans plusieurs séries (XY, Générations, Soleil et Lune, Duo de Choc,
  Éclipse Cosmique), les 21 à 30 cartes lues sont toutes en « normale » seule. L'application
  ne proposait que les versions connues : une reverse bien réelle ne pouvait pas être
  enregistrée.
- **Images** : 3 863 cartes sur 22 349 n'ont pas d'image française (TCG Pocket compris).
  Pour 2 186 d'entre elles, TCGdex a l'image de l'édition anglaise, sous le même id.

## Décision

- **Versions** : TCGdex suggère, il n'interdit plus. Au scan, ses versions restent seules
  montrées d'abord, avec la même version choisie d'avance ; « Ma version n'est pas là »
  montre toutes les autres. Sur la fiche, toutes les versions sont proposées, ce qui
  remplace sur ce point l'[ADR 0036](0036-exemplaires-en-lignes.md).
- **Images** : une carte sans image française prend l'image anglaise, avec la mention
  « Image en anglais » au choix de la carte, dans la recherche et sur la fiche.
- La liste anglaise (2,4 Mo) est lue une fois par semaine, seulement pour en tirer la table
  des images manquantes, seule gardée en cache. Son échec laisse les cartes sans image.
- `imageUrl` garde l'URL anglaise. Pour les lignes déjà en collection, le passage des prix
  complète une image absente et remplace l'anglaise dès qu'une française existe.

## Conséquences

- L'enfant peut choisir une version qui n'existe pas : c'est à lui de regarder sa carte.
- Une version inconnue de TCGdex peut ne pas avoir de prix estimé, ou recevoir pour une holo
  celui de la carte normale ; le prix vérifié ([ADR 0042](0042-saisie-prix-verifie.md)) corrige.
- Le premier chargement de l'index télécharge 2,4 Mo de plus.
- Une ligne déjà en collection reçoit son image à la relecture de sa version : au plus une
  semaine pour une carte à moins de 1 € ([ADR 0048](0048-grosses-collections.md)).
- Environ 1 700 cartes restent sans image, faute d'image anglaise.
