# 0015 — Styles centralisés, organisés façon SMACSS

- **Statut** : Acceptée
- **Date** : 2026-12-20

## Contexte

Le design « Arène » ([0011](0011-design-arene.md)) repose sur un petit nombre de motifs
répétés partout : panneau à coin coupé, bouton, vignette de carte, puces, barre de
progression. Les maquettes (D-02) les définissent dans une seule feuille,
`docs/design/maquettes/arene.css`.

Angular pousse plutôt à écrire le style dans chaque composant (encapsulation). Avec ce
design, ce serait dupliquer les mêmes motifs d'un écran à l'autre et risquer qu'ils
divergent. Le budget de 4 ko de style par composant va dans le même sens.

## Décision

**Presque tout le style est global**, dans `src/styles/`, rangé selon les catégories de
[SMACSS](https://smacss.com/) et importé par `src/styles.scss` dans cet ordre :

| Dossier / fichier | Catégorie | Contenu | Nommage |
| --- | --- | --- | --- |
| `_theme.scss` | Theme | variables CSS des thèmes clair et sombre, échelle (tailles, espacements, formes) | `--nom` |
| `_fonts.scss` | Base | `@font-face` de Chakra Petch | — |
| `_base.scss` | Base | éléments HTML nus (`body`, titres, `button`, focus) | sélecteurs d'éléments |
| `layout/` | Layout | grandes zones de l'écran (coquille, contenu) | préfixe `l-` (`l-app`, `l-app__nav`) |
| `modules/` | Module | motifs réutilisables, un fichier par module | `module`, `module__partie`, `module--variante` |
| `_state.scss` | State | états transverses, mouvements réduits | préfixe `is-`, ou attributs ARIA |

Règles :

- **Aucune couleur en dur** hors de `_theme.scss` : tout passe par les variables.
- Un état qui a un sens pour l'accessibilité s'exprime par l'**attribut ARIA**
  (`aria-current`, `aria-pressed`, `hidden`) plutôt que par une classe `is-`.
- Un module ne se positionne pas lui-même (ni marge extérieure, ni placement dans une
  grille) : c'est son contexte qui le place.
- **Le style d'un composant Angular se limite à son placement dans son contexte** (zone de
  grille, marges, alignement) et à de petits ajustements propres à l'écran. Un motif
  qui revient sur deux écrans devient un module global.
- Les pages de mise au point (`/ocr-test`, `/ocr-bench`) gardent leur style local, mais
  avec les variables du thème.

## Conséquences

- Les classes des maquettes sont reprises presque telles quelles : passer d'une maquette
  à un écran Angular revient surtout à recopier le HTML.
- Le style global est chargé dès le départ (quelques ko), y compris pour des modules
  qu'un écran n'utilise pas : un coût acceptable.
- Sans encapsulation, les noms doivent rester uniques : un nom de module par fichier,
  et les parties préfixées par le nom du module.
