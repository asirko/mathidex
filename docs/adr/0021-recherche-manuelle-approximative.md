# 0021 — Recherche manuelle : correspondance approximative maison, sans bibliothèque

- **Statut** : Acceptée
- **Date** : 2026-12-23

## Contexte

Quand le scan échoue, l'enfant cherche la carte à la main (E7-03) : par extension et
numéro, ou par nom avec autocomplétion. Il écrit « Salameche », « dracofeu »,
« pikatchu » : la recherche doit ignorer accents et casse, et tolérer quelques fautes.
Elle porte sur l'index local des cartes ([0018](0018-index-local-des-cartes.md)) :
22 349 cartes, 4 582 noms distincts, sans appel réseau.

Deux voies :

- une bibliothèque de recherche floue (Fuse.js, MiniSearch, uFuzzy…) : quelques ko à
  quelques dizaines de ko de plus, son propre score (Bitap, n-grammes), difficile à
  accorder avec celui des candidats OCR ;
- les fonctions déjà écrites et testées pour les candidats (`fuzzy-text.ts` : `normalizeName`,
  `editDistance` de Levenshtein, `nameTolerance`).

## Décision

- Pas de bibliothèque : la recherche manuelle (`features/recherche/manual-search.ts`)
  réutilise `normalizeName`, `editDistance` et `nameTolerance` (aucune faute jusqu'à
  4 lettres, une jusqu'à 7, deux au-delà).
- Chaque nom distinct reçoit un rang, du plus sûr au moins sûr : nom exact, début du nom
  (autocomplétion), début d'un autre mot (« ondine »), nom entier avec fautes, début du
  nom avec fautes, morceau du nom (3 lettres au moins). Un petit bonus départage deux noms
  d'un même rang sans jamais les faire changer de rang.
- Les cartes suivent l'ordre des noms, puis l'extension la plus récente. L'extension et le
  numéro (« 25 », « 4/102 », « TG05 ») restreignent d'abord les cartes ; l'autocomplétion ne
  propose alors que les noms qui restent.

## Conséquences

- Aucune dépendance ajoutée ; le comportement face aux fautes est le même que pour l'OCR.
- Chaque frappe compare la saisie aux 4 582 noms (quelques distances d'édition sur des mots
  courts) : quelques millisecondes, sans index de recherche à construire.
- Pas de tolérance phonétique (« dracofe » à 7 lettres n'admet qu'une faute) : il faut
  taper un peu plus. À revoir si l'enfant bute souvent.
