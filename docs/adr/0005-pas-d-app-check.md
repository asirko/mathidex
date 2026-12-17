# 0005 — Pas d'App Check

- **Statut** : Acceptée
- **Date** : 2026-12-17

## Contexte

App Check (reCAPTCHA) protège contre les clients non légitimes. Il ajoute une clé de site,
un jeton de debug pour les émulateurs et de la complexité.

## Décision

On ne l'active pas : la liste blanche ([0003](0003-liste-blanche-allowedusers.md)) suffit
pour une application familiale.

## Conséquences

Configuration plus simple. À reconsidérer si l'app s'ouvrait à d'autres utilisateurs.
