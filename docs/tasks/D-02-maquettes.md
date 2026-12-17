# D-02 — Maquettes des écrans

- **Qui** : session Claude Code avec Alexandre
- **Branche** : main (documentation seule)
- **Démarrée le** : 2026-12-17

## Objectif

Rendre visible le design Arène ([ADR 0011](../adr/0011-design-arene.md)) sur les vrais
écrans de l'appli, en clair et en sombre, au téléphone et à la tablette, pour le valider
avant le shell (E0-11), qui en reprendra les variables CSS et les composants.

Non-objectifs : pas de code Angular, pas de données réelles, pas d'interactions au-delà
de la bascule de thème. Anti-objectifs : style enfantin, look « appli boursière », tout
élément officiel Pokémon autre que les images de cartes TCGdex.

## Approches envisagées

- **HTML/CSS statique dans le dépôt** (retenue) : vraies variables CSS, versionné,
  réutilisable pour `styles.scss`, consultable sur la tablette.
- Artefact Claude hors dépôt : plus rapide à partager, mais non versionné et à refaire
  au moment du code.

## Conception

- Emplacement : `docs/design/maquettes/`
  - `arene.css` : variables des deux thèmes (`[data-theme]` + `prefers-color-scheme`),
    typo, panneaux à coin coupé, barres, liserés de rareté, grille de cartes, navigation.
    Candidat direct pour `src/styles.scss`.
  - `index.html` : sommaire des écrans.
  - une page par écran ; chaque page montre côte à côte **téléphone portrait**,
    **tablette portrait** et **tablette paysage**, avec un bouton clair/sombre.
- Police : Chakra Petch via `@fontsource/chakra-petch` en devDependency (réutilisée par
  E0-11 pour l'embarquer dans le build, sans CDN).
- Images : quelques vraies cartes TCGdex (URL `assets.tcgdex.net`), données fictives
  mais plausibles.
- **Tour 1** : accueil/valeur + collection → validation du style.
  **Tour 2** : séries, fiche carte, scan, choix des candidats, recherche manuelle,
  connexion.

## Choix proposés (à valider sur les maquettes)

- **Texte courant** : police système (`system-ui`), Chakra Petch pour titres et chiffres —
  meilleure lisibilité à 14 px.
- **Évolution de la valeur** : sur l'accueil, la valeur totale, « Dernier ajout : +X € »,
  la liste des derniers ajouts avec ce que chaque carte a apporté, et le top 3 des cartes
  les plus chères. Aucune courbe, aucun pourcentage.
- **Raretés TCGdex → liseré** (à vérifier sur l'API) : Commune → gris ; Peu commune,
  Rare, Holo Rare → bleu ; Double rare, Ultra rare, Illustration rare, Rare V/VMAX/ex →
  violet ; Illustration spéciale rare, Hyper rare, Secrète, Chromatique → or.
- Bandeau « Collection de Mathis » montré sur une variante téléphone (vue parent).
- Contrastes vérifiés (WCAG AA) ; les couleurs ajustées seront reportées dans l'ADR 0011.

## Critères de fin

- Les 8 écrans existent aux 3 formats, en clair et en sombre.
- Contrastes AA vérifiés ; les choix ci-dessus tranchés et reportés dans l'ADR 0011.
- Backlog : D-02 ✅, fiche supprimée.

## Notes

### Tour 1 — accueil et collection (2026-12-17)

- Fait : `arene.css`, `donnees.js` (vraies cartes TCGdex), `maquette.js`, `ecrans/accueil.html`,
  `ecrans/collection.html`, `index.html` (aperçu des 3 formats, bascule de thème, vue parent).
- Aperçu local : `python -m http.server 4300 --directory docs/design/maquettes`
  (les cadres ne s'affichent pas en `file://`).
- Police : woff2 500/600/700 copiés dans `fonts/` depuis `@fontsource/chakra-petch` (licence OFL jointe).
- Contrastes (WCAG AA, ≥ 4,5:1 pour le texte) : l'or clair de l'ADR (`#B87A00`, 3,3:1 sur fond)
  ne passe pas pour les petits montants → **`#8F5D00`** (≥ 4,7:1 sur tous les fonds clairs).
  Le reste de la palette de l'ADR passe tel quel.
- Ajout d'une couleur **action** (Scanner, liens, focus) pour ne jamais utiliser l'or sur un
  bouton : cyan `#3FD0E0` en sombre, `#00778A` en clair (≥ 4,4:1).
- Correspondance complète raretés TCGdex → liseré : `NIVEAU_RARETE` dans `donnees.js`.
- Tour 1 validé ; choix reportés dans l'ADR 0011 (palette, couleur action, police, raretés, évolution).

### Tour 2 — autres écrans (2026-12-17)

- Fait : `connexion` (+ état refusé `?erreur=1`), `series`, `serie` (151 complète, emplacements
  manquants en pointillés, cartes spéciales au-delà de 165 à part), `carte` (fiche),
  `scan` (+ état `?etat=lecture`), `candidats` (+ moment fort `?etat=ajoutee`),
  `recherche`. Tous visibles dans `index.html`.
- Le viseur de scan reste sombre quel que soit le thème (image caméra) ; il occupe tout
  l'écran, sans barre de navigation. Les zones Nom et Numéro dessinées suivent
  `DEFAULT_ZONES` de `card-zones.ts`.
- Pas de courbe de prix sur la fiche : la liste des changements (`priceHistory`) suffit.
- Animation « carte ajoutée » (entrée + reflet), coupée par `prefers-reduced-motion`.
- Reste : validation par Alexandre (et par Mathis sur la tablette), puis D-02 ✅.
