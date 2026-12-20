# E2 — Domaine personnalisé `mathidex.lets-code.fr`

- **Qui** : propriétaire du projet (actions manuelles), guidé par Claude
- **Branche** : main (documentation uniquement)
- **Démarrée le** : 2026-12-20

## Objectif

Servir l'app sur `https://mathidex.lets-code.fr` (E2-01, E2-02, E2-03).

## Critères de fin

- Firebase Hosting affiche le domaine comme « Connecté », certificat HTTPS actif.
- `https://mathidex.lets-code.fr` sert l'app.
- La connexion Google fonctionne sur ce domaine (domaine autorisé dans Authentication).

## Notes

Procédure : README, section « Domaine personnalisé ».

- 2026-12-20 : domaine ajouté dans Hosting (E2-01 ✅), CNAME OVH propagé, Google activé dans
  Authentication et domaine autorisé (E2-03 ✅). Reste : certificat HTTPS en cours
  d'émission par Firebase, puis vérifier la connexion Google sur le domaine (E2-02).
