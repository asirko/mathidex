# 0031 — Guidage en direct : détection du contour dans un Web Worker

- **Statut** : Acceptée
- **Date** : 2026-12-24

## Contexte

Le guidage en direct (E7-06) cherche le contour de la carte sur le flux vidéo pendant la
visée, pour dessiner ce contour, dire à l'enfant quoi corriger et déclencher la capture
tout seul. La détection de E3 ([0013](0013-detection-carte-opencv.md)) prend 50 à 120 ms
sur un PC rapide : sur une tablette quelques fois plus lente, faite sur le fil principal,
elle figerait l'interface plusieurs fois par seconde.

## Décision

- La détection tourne dans un **Web Worker de module** (`contour.worker.ts`, compilé par
  Angular avec `tsconfig.worker.json`). Le code de détection est partagé : il prend une
  image RGBA (`findCardCorners`), sans DOM.
- Le worker charge **sa propre copie d'OpenCV.js**, toujours servie par notre Hosting
  (`/opencv/opencv.js`, en cache du service worker). Un worker de module n'a pas
  `importScripts` : le script UMD est récupéré par `fetch` et exécuté par `new Function`.
- Images analysées : **360 px au plus grand côté**, réduites par `createImageBitmap` et
  transférées au worker ; **au plus 4 analyses par seconde, une seule à la fois** (la
  cadence baisse d'elle-même sur un appareil lent). Une boucle à minuteur plutôt que
  `requestVideoFrameCallback`, qui suivrait la cadence de la caméra (1 image/s pour la
  caméra simulée).
- Les critères (taille, vue de face, stabilité, netteté) et la capture automatique sont
  des fonctions pures testées (`guidage.ts`). Le bouton de capture reste.
- Sans worker (vieux navigateur, tests) ou si OpenCV ne se charge pas dans le worker, pas
  de guidage : l'écran de scan reste comme avant.

## Conséquences

- Le fil principal reste à 60 images/s pendant la visée, même ralenti ×6 dans Chrome
  (mesures dans le backlog, E7-06).
- OpenCV est chargé deux fois (fil principal pour la capture, worker pour le guidage) :
  plus de mémoire et un second démarrage d'OpenCV sur la tablette. Si c'est trop lourd,
  la capture (détection et redressement) pourra passer elle aussi dans le worker.
- `new Function` exige qu'aucune politique de sécurité du contenu n'interdise
  `unsafe-eval` ; il n'y en a pas aujourd'hui (à revoir si on en ajoute une).
- Le ralentissement du processeur des DevTools ne s'applique pas aux workers : pour
  simuler un appareil lent, il faut aussi ralentir le worker à la main.
