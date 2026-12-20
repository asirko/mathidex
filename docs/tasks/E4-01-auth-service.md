# E4-01 — `AuthService` : connexion Google, déconnexion, utilisateur courant

- **Qui** : session Claude Code
- **Branche** : claude/e4-01-auth
- **Démarrée le** : 2026-12-20

## Objectif

Un service `AuthService` (signals, `inject()`) qui expose l'utilisateur Firebase courant
et permet de se connecter avec Google et de se déconnecter. Socle de E4-02 (page de
connexion, garde) et de E4-06 (collection active, [ADR 0017](../adr/0017-collections-et-membres.md)).

## Critères de fin

- `utilisateur` : signal de l'utilisateur connecté (`null` sinon), suit `onAuthStateChanged`.
- `pret` : signal vrai dès que Firebase a donné l'état initial (pour la future garde de route).
- `connecte` : signal dérivé.
- `seConnecter()` : popup Google ; une fermeture de la popup par l'enfant n'est pas une erreur.
- `seDeconnecter()`.
- Tests Vitest sans Firebase réel (fonctions de `@angular/fire/auth` simulées).
- Lint, tests et build passent.

## Notes

- Pas de règles touchées : elles relèvent de E4-05.
- La collection active (ADR 0017) n'est pas dans ce service : E4-06.
