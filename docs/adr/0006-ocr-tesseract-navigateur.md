# 0006 — OCR Tesseract.js dans le navigateur, fichiers servis par notre Hosting

- **Statut** : Acceptée
- **Date** : 2026-12-17

## Contexte

Pas de serveur (voir [0002](0002-firebase-spark-sans-serveur.md)), et l'app doit fonctionner
hors ligne après le premier chargement.

## Décision

- Tesseract.js, qui tourne dans son propre Web Worker, est importé dynamiquement
  (chargé à la demande) depuis l'écran de scan uniquement.
- Les fichiers worker, core (WASM) et traineddata `fra` + `eng` proviennent de paquets npm
  (`tesseract.js`, `tesseract.js-core`, `@tesseract.js-data/*`). Ils sont copiés au build
  dans `/tesseract/` et servis par notre Hosting, sans CDN tiers.
- Le service worker Angular les met en cache (groupe `lazy`).
- On n'OCRise que des zones recadrées et prétraitées (bas de la carte, puis nom en haut
  pour les vieilles cartes), pas la carte entière.

## Conséquences

- Premier scan plus lent (téléchargement de plusieurs Mo), puis fonctionnement hors ligne.
- La page de test OCR mesure si les performances tiennent sur la tablette.
