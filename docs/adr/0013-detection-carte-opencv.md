# 0013 — Détection et redressement de la carte avec OpenCV.js

- **Statut** : Acceptée
- **Date** : 2026-12-17

## Contexte

Les premiers essais de la page de test OCR, faits au smartphone sur des cartes affichées
sur un écran, donnaient peu de bons résultats (confiance de 17 à 42 %). Il fallait viser très
précisément, car les zones lues étaient fixes par rapport au cadre de visée. En plus, l'image
venait du flux vidéo, souvent limité à 1080p, alors que le numéro mesure environ 1,5 mm.

## Décision

La reconnaissance se fait en deux phases :

1. **Trouver et redresser la carte** avec OpenCV.js : contours (Canny, puis seuillage d'Otsu en
   repli) sur une image réduite à 800 px, plus grand quadrilatère aux proportions d'une carte
   (63 × 88, avec une tolérance), puis redressement de la perspective sur l'image en pleine
   résolution, vers 1260 × 1760 px. Si rien n'est trouvé, on prend le cadre de visée.
2. **OCR** sur des zones fixes de cette carte redressée.

Autres choix :

- La capture utilise une vraie photo (`ImageCapture.takePhoto()`, pleine résolution du
  capteur), avec l'image vidéo en repli.
- OpenCV.js provient du paquet npm `@techstark/opencv-js` (build officiel d'OpenCV 5.0, environ
  13 Mo, compressé par le Hosting). Il est copié au build dans `/opencv/`, servi par notre
  Hosting, chargé par une balise `<script>` à la demande et mis en cache par le service worker,
  comme Tesseract ([0006](0006-ocr-tesseract-navigateur.md)).
- La géométrie (ordre des coins, ratio, orientation) est en fonctions pures testées.

## Conséquences

- La position de la carte dans le cadre compte beaucoup moins. La détection est plus fiable sur
  un fond uni et contrasté : l'app le conseille.
- Une carte couchée est remise à la verticale, mais peut se retrouver à l'envers (à traiter si
  besoin).
- Premier chargement plus lourd (OpenCV en plus de Tesseract), puis hors ligne.
- La même carte redressée servira si l'on ajoute un jour une reconnaissance par comparaison
  d'images.
