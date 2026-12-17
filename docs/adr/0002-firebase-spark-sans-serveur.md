# 0002 — Firebase Spark, aucun code serveur, aucune photo stockée

- **Statut** : Acceptée
- **Date** : 2026-12-17

## Contexte

Objectif : coût d'hébergement nul. Le plan Spark n'inclut ni Cloud Functions ni Cloud Storage.

## Décision

- Projet Firebase `mathidex-5c8e4`, plan Spark uniquement.
- Services utilisés : Hosting, Firestore, Authentication (Google).
- Aucune photo n'est envoyée ni stockée : l'image reste sur l'appareil, seul le résultat
  de la reconnaissance (identifiant TCGdex, variante, prix…) est enregistré.

## Conséquences

- Toute la logique (OCR, appels TCGdex, calculs de prix) tourne dans le navigateur.
- La sécurité repose entièrement sur les règles Firestore (voir [0003](0003-liste-blanche-allowedusers.md)).
