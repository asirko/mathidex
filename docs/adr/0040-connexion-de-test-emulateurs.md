# 0040 — Connexion de test sur les émulateurs, absente de la production

- **Statut** : Acceptée
- **Date** : 2026-12-25

## Contexte

En développement, la connexion Google passe par la popup de l'émulateur Auth (E4-01,
E4-03). Le panneau navigateur dans lequel Claude vérifie l'app ouvre cette popup dans le
même onglet : l'émulateur ne retrouve plus la page qui l'a ouverte (« No matching frame »)
et la connexion échoue. Claude ne peut donc pas voir les pages derrière la connexion.

Passer la connexion en redirection sur les émulateurs ferait suivre au développement un
autre chemin que la production, et demanderait toujours de passer par l'écran de
l'émulateur. Le sujet ne doit en aucun cas être visible des utilisateurs de l'app.

## Décision

- **Connexion de test** : sur les émulateurs seulement, l'écran de connexion propose un
  bouton par compte fictif du seed (`@example.com`). Il connecte le compte par
  `signInWithCredential` avec un jeton Google non signé, que seul l'émulateur Auth accepte.
  Le contrôle d'accès reste le même (liste blanche, ADR 0003) : le compte « intrus » est
  refusé comme un vrai compte hors liste.
- **Sans clic** : `/connexion?compteTest=<compte>` connecte ce compte en ouvrant la page,
  puis renvoie vers `?retour=` comme une connexion normale.
- **Absente de la production** : les comptes et le jeton vivent dans
  `src/environments/connexion-test.development.ts`, qui remplace
  `connexion-test.ts` (`null`) dans la configuration `development` (`fileReplacements`,
  comme `environment.ts`). Le build de production ne contient donc ni les boutons ni les
  comptes. `npm run build` le vérifie après coup (`scripts/verifier-build.mjs`) et échoue
  s'il en trouve une trace.
- **Données de test** : `npm run emulators:seed` ajoute à la collection « Démo » quelques
  cartes fictives de 151, dont des cartes spéciales, pour vérifier la vue « séries ».

## Conséquences

- Claude peut vérifier toutes les pages dans le panneau navigateur, avec des données
  reproductibles.
- Les comptes fictifs sont décrits à deux endroits (seed Node et fichier de développement
  de l'app) : les garder alignés.
- Un build lancé avec `--configuration development` échoue à la vérification : c'est
  voulu, ce build ne doit jamais être déployé.
- Rien ne change pour l'enfant : en production, l'écran de connexion est identique.
