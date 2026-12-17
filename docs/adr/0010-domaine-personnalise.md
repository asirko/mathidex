# 0010 — Domaine `mathidex.lets-code.fr`

- **Statut** : Acceptée
- **Date** : 2026-12-17

## Contexte

Le domaine `lets-code.fr` est déjà enregistré chez OVH. Firebase Hosting gère les domaines
personnalisés gratuitement, avec un certificat HTTPS automatique.

## Décision

- L'app est servie sur `mathidex.lets-code.fr` (l'URL `*.web.app` reste active).
- Les enregistrements DNS (TXT de vérification, puis A ou CNAME) sont créés à la main dans
  la zone OVH, d'après ce qu'affiche la console Firebase.
- Le domaine est ajouté aux domaines autorisés de Firebase Authentication.

## Conséquences

La procédure est décrite dans le README, section « Domaine personnalisé ».
