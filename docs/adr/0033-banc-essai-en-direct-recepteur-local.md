# 0033 — Banc d'essai en direct : évaluation des lectures et récepteur local des photos

- **Statut** : Acceptée
- **Date** : 2026-12-24

## Contexte

L'OCR reste mauvais sur les vraies photos, surtout pour le nom. Le banc `/ocr-bench`
(E3-13) ne rejoue que les 55 photos de `dataset/photos`, étiquetées à la main dans
`real-photos.ts`. Pour l'améliorer, il faut beaucoup plus d'exemples de cartes mal lues,
pris avec le téléphone ou la tablette, et les rejouer après chaque réglage.

Contraintes : plan Spark (pas de Cloud Storage, ADR [0028](0028-photos-scans-rates-cloud-storage.md)
reste « Proposée »), aucune photo envoyée hors de l'appareil par l'application déployée.
Les séances de photos se font avec un téléphone ou une tablette qui ouvre le serveur de
développement du PC par le réseau local.

## Décision

- **Essai en direct** dans le banc : on prend une photo (`<input type="file"
  capture="environment">`, qui ouvre l'appareil photo sans exiger HTTPS sur le réseau
  local), la vraie chaîne de lecture s'exécute, puis on **désigne la bonne carte** (parmi
  les candidats ou par la recherche manuelle), ou « carte introuvable ». Le banc note seul
  nom, numéro et code ; on ajoute un commentaire.
- **Récepteur local** : `npm run banc` lance un petit serveur Node (`scripts/banc.mjs`) sur
  `127.0.0.1`, puis `ng serve --host 0.0.0.0` avec un proxy `/banc-api` vers ce serveur.
  Il écrit la photo d'origine dans `dataset/photos/BANC-<date>.jpg` et l'évaluation dans
  `dataset/evaluations.json`. Les ports sont pris libres au démarrage (pas de collision
  entre worktrees, esprit de l'ADR [0029](0029-ports-emulateurs-par-copie.md)).
- La page n'enregistre que si `GET /banc-api/etat` répond : en production, ou avec un
  simple `npm start`, le bouton devient « Copier (JSON) » et la photo n'est gardée nulle part.
- `dataset/evaluations.json` n'est **pas importé** par l'application (sinon chaque
  enregistrement rechargerait la page) : le mode « Vraies photos » le lit au besoin par le
  récepteur et le fusionne avec `real-photos.ts`.
- Les nouvelles photos sont **versionnées**, comme les 55 premières : le banc marche sur
  toute copie du dépôt. Elles ne doivent montrer que des cartes (pas de visage).
- Visibilité : lien « Banc d'essai » dans le menu du compte **pour le super-admin ou en
  développement** ; en production, `/ocr-bench` et `/ocr-test` sont réservés au super-admin.

## Conséquences

- Constituer un lot d'exemples étiquetés devient rapide et se fait depuis le téléphone.
- Le dépôt public grossit (photos de 2 à 5 Mo) : à surveiller, une réduction à l'écriture
  pourra venir plus tard.
- Le téléphone doit être sur le même réseau que le PC, et le pare-feu Windows doit laisser
  passer le port du serveur de développement.
- Pas de viseur ni de guidage en direct dans le banc : `getUserMedia` exige HTTPS hors de
  `localhost`. L'appareil photo du téléphone donne de toute façon de meilleures images.
