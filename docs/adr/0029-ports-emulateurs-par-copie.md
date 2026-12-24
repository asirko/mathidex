# 0029 — Ports des émulateurs propres à chaque copie du dépôt, arrêt par PID retenus

- **Statut** : Acceptée
- **Date** : 2026-12-24

## Contexte

Plusieurs sessions travaillent en même temps, chacune dans son worktree
(`.claude/worktrees/…`). Les ports des émulateurs étaient fixés en dur : `firebase.json`
(Auth 9099, Firestore 8080, UI 4000, Hosting 5000), `firebase.providers.ts` et
`seed-emulators.mjs`. Le 2026-12-23, deux sessions se sont disputé ces ports. Une vérification
a dû être abandonnée, et une session a écrit par erreur dans l'émulateur Firestore d'une autre.

Par ailleurs, sous Windows, tuer `firebase emulators:start` laisse le `java.exe` de
l'émulateur Firestore orphelin sur son port. C'est arrivé deux fois.

## Décision

- **Un créneau de ports par copie du dépôt.** `npm run emulators` passe par
  `scripts/emulateurs.mjs`. Ce script prend le premier créneau libre, c'est-à-dire tous les
  ports de base décalés de 0, 10, 20… jusqu'à 90 (les plages restent disjointes), en
  essayant d'abord le créneau précédent. Il écrit ensuite :
  - `firebase.emulateurs.json` : `firebase.json` avec ces ports, passé à `firebase --config` ;
  - `.emulateurs.json` : le décalage, les ports et les PID des émulateurs lancés.

  Les deux fichiers sont ignorés par git. `EMULATEURS_DECALAGE`, en variable ou dans `.env`,
  impose un créneau.
- **L'app et le seed suivent.** `scripts/firebase-config.mjs` (lancé avant `npm start`)
  écrit `portsEmulateurs` dans `src/environments/firebase-config.ts`, qui est généré, et
  `firebase.providers.ts` les utilise. `seed-emulators.mjs` lit `.emulateurs.json`.
- **Tests des règles.** `npm run test:rules` passe aussi par le script (`exec`), avec sa
  propre config, sur un créneau libre. Il ne touche pas à l'état d'émulateurs déjà lancés
  dans la même copie. `FIRESTORE_EMULATOR_HOST` est fourni par `firebase emulators:exec`.
- **Arrêt par PID retenus.** Une fois Auth et Firestore prêts, le script relève les PID qui
  écoutent sur ses ports (`netstat -ano` ou `lsof`). `npm run emulators:stop` tue l'arbre de
  ces PID-là (`taskkill /T` sous Windows), seulement s'ils écoutent encore sur nos ports :
  jamais les émulateurs d'une autre copie. `npm run emulators` fait de même au démarrage,
  pour libérer son créneau des orphelins d'un lancement précédent.

## Conséquences

- Plusieurs copies du dépôt lancent leurs émulateurs, leurs tests des règles et leur app en
  même temps. Ceci a été vérifié : émulateurs sur le créneau 0 et tests des règles sur le
  créneau 10 en parallèle, puis l'app complète sur le créneau 20.
- Le serveur de développement lit les ports au démarrage : si les émulateurs changent de
  créneau, il faut relancer `npm start`. L'ordre habituel (émulateurs, puis app) suffit.
- Le port du serveur de développement (4200) reste partagé : deux `npm start` en même temps
  demandent toujours `ng serve --port`.
- Une tâche tuée brutalement laisse encore des orphelins, mais on sait les retrouver et les
  arrêter sans risque pour les autres copies.
- `firebase.json` garde les ports de base : la CI et `firebase deploy` ne changent pas.
