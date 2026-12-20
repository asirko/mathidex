# E0-11 — Shell de l'app : layout tablette, navigation, thème

- **Qui** : session Claude Code
- **Branche** : main
- **Démarrée le** : 2026-12-20

## Objectif

Poser la coquille de l'application d'après les maquettes D-02 ([ADR 0011](../adr/0011-design-arene.md)) :
thèmes clair et sombre, en-tête, navigation à 3 entrées (barre en bas, sur le côté en
tablette paysage), styles centralisés façon SMACSS ([ADR 0015](../adr/0015-styles-smacss.md)).

## Critères de fin

- Styles globaux en partiels SMACSS (thème, base, layout, modules, états), repris de
  `docs/design/maquettes/arene.css` ; police Chakra Petch servie par notre Hosting.
- `ThemeService` : suit l'appareil, bouton pour forcer clair/sombre, choix mémorisé — testé.
- Composant shell : en-tête (titre de la page ou logo), bouton de thème, navigation
  Collection / Scanner / Séries.
- Collection et Séries : pages « bientôt ici » ; Scanner ouvre `/ocr-test` en plein écran.
- Pages OCR de debug lisibles dans les deux thèmes, avec un retour vers l'app.
- Vérifié en téléphone, tablette portrait et paysage, clair et sombre. Lint, tests, build OK.

## Notes

- Le bandeau « Collection de Mathis » est stylé mais branché plus tard (E4-06).
