# 0037 — Mise à jour annoncée, nouveautés tirées des commits, version figée sans changement du front

- **Statut** : Acceptée
- **Date** : 2026-12-25

## Contexte

Jusqu'ici, l'app se rechargeait d'elle-même dès que le service worker avait téléchargé une
nouvelle version : l'enfant voyait l'écran se recharger sans comprendre pourquoi, parfois en
plein scan. On veut le prévenir avant, puis lui montrer ce qui a changé.

Deux obstacles :

- Chaque build produisait une nouvelle version pour le service worker, même sans aucun
  changement du front : `APP_VERSION` contenait l'heure du build et le commit de `HEAD`, et
  `ngsw.json` porte un `timestamp` (heure du build) qui entre dans le hachage de la version.
  Une fusion de documentation déclenchait donc une mise à jour.
- Il n'existe aucun journal des nouveautés écrit pour l'utilisateur.

## Décision

- **Modale de mise à jour.** Sur `VERSION_READY`, une modale « Nouvelle version » s'affiche
  avec un seul bouton « Mettre à jour », qui recharge l'app. Pas de « Plus tard » : on prévient,
  mais on applique toujours.
- **Nouveautés dans les commits.** Le message d'un commit de fusion sur `main` porte une ou
  plusieurs lignes `Nouveauté : <texte pour l'enfant>`. Seules ces lignes alimentent le
  journal : le reste de l'historique (refactorisation, doc, outillage) n'est pas listé.
- **Journal généré au build.** `scripts/nouveautes.mjs` lit `git log` et génère
  `src/app/core/nouveautes/journal.ts` (ignoré par git) : la version du front et les
  nouveautés les plus récentes. Il tourne avant `start`, `build`, `test` et `lint`, comme la
  config Firebase. La CI récupère l'historique complet (`fetch-depth: 0`).
- **Version du front.** C'est le dernier commit qui touche le front (`src/`, `public/`,
  configuration Angular et service worker, dépendances) ou qui porte une nouveauté. Son
  libellé (« 25/12 14:03 · abc1234 », heure de Paris) remplace le `--define APP_VERSION` de la
  CI.
- **Build reproductible.** Après le build, le `timestamp` de `ngsw.json` est remplacé par la
  date de la version du front. Une fusion sans impact sur le front produit alors un
  `ngsw.json` identique : le service worker ne voit aucune nouvelle version, aucune modale ne
  s'affiche. Le Hosting est toujours déployé (les changements de `firebase.json` s'appliquent).
- **Dernière visite.** La date de la version vue en dernier est gardée dans le `localStorage`.
  À la toute première ouverture, rien ne s'affiche : on enregistre seulement la version. Aux
  ouvertures suivantes, les nouveautés plus récentes s'affichent dans une modale, puis la date
  est mise à jour.

## Conséquences

- Écrire une ligne `Nouveauté :` est un geste à ne pas oublier en fusionnant une feature
  visible ; sans elle, la mise à jour s'applique mais la modale des nouveautés ne s'affiche pas.
- Une mise à jour de dépendance qui change le bundle déclenche la modale de mise à jour, sans
  nouveautés à lister : c'est voulu, le code servi a bien changé.
- La liste des chemins « front » est à tenir à jour dans `scripts/nouveautes/journal.mjs`
  si un nouveau dossier entre dans le build.
- Le `timestamp` de `ngsw.json` ne sert qu'à `applicationMaxAge`, que nous n'utilisons pas.
