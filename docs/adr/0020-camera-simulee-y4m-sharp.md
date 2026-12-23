# 0020 — Caméra simulée : vidéo Y4M fabriquée avec `sharp`

- **Statut** : Acceptée
- **Date** : 2026-12-23

## Contexte

Faute de tablette, le flux de scan doit se tester sur PC (E7-07). Chrome sait remplacer la
caméra par un fichier (`--use-fake-device-for-media-stream`,
`--use-file-for-fake-video-capture`), mais n'accepte que deux formats :

- **MJPEG** : une suite de JPEG, lue à 30 images par seconde, cadence fixe. Pour garder
  une photo 3 s à l'écran, il faut la répéter 90 fois ; le fichier est chargé en mémoire.
- **Y4M** (YUV4MPEG2) : des images brutes YUV 4:2:0, avec la cadence dans l'en-tête.
  Une image par seconde suffit (la photo est fixe), et Chrome lit le fichier au fil de
  l'eau.

Il faut aussi décoder les photos du jeu de données, appliquer leur orientation EXIF et
les redimensionner au format d'une caméra arrière de tablette (1080 × 1920 ou 1920 × 1080).
L'outillage reste local ([ADR 0008](0008-outillage-local.md)) : pas de ffmpeg installé.

## Décision

- La vidéo est un fichier **Y4M** à 1 image par seconde (réglable), écrit par un script
  Node (`scripts/fake-camera.mjs`) ; l'en-tête Y4M et la conversion RGB → I420
  (BT.601) sont des fonctions pures testées.
- Le décodage, l'orientation EXIF et le redimensionnement passent par **`sharp`**, en
  devDependency (binaires précompilés pour Windows, macOS et Linux, sans ffmpeg ni outil
  global). Il n'est chargé que par ce script, jamais par l'application.
- La vidéo est écrite dans `tmp/fake-camera/` (ignoré par git), refaite seulement si une
  photo est plus récente ou si on la force. Rien ne sort de la machine.

## Conséquences

- Un `npm ci` suffit pour fabriquer la vidéo, sur les trois systèmes.
- Le fichier est gros (environ 3 Mo par seconde de vidéo en 1080p, soit ~500 Mo pour le
  jeu de données à 3 s par photo), mais il est jetable et reste sur le disque local.
- `sharp` alourdit un peu `npm ci` (binaire natif téléchargé à l'installation).
