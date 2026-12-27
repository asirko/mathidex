# 0030 — node_modules partagé entre worktrees, par version du lockfile

- **Statut** : Acceptée
- **Date** : 2026-12-24

## Contexte

Chaque tâche se fait dans un worktree git dédié (`.claude/worktrees/…`), et chaque worktree
relançait un `npm ci` complet : plusieurs minutes sous Windows et une copie de plus de
`node_modules` sur le disque, alors que le `package-lock.json` est presque toujours le même
d'un worktree à l'autre. Changer de gestionnaire de paquets (pnpm et son store partagé)
toucherait la CI, le lockfile et les habitudes du projet pour un gain local.

## Décision

`npm run deps` ([`scripts/deps-worktree.mjs`](../../scripts/deps-worktree.mjs)) remplace
`npm ci` dans les worktrees :

- un `node_modules` par **clé** = empreinte SHA-256 du `package-lock.json` + plateforme +
  architecture + version majeure de Node (binaires natifs), rangé hors du dépôt dans
  `~/.cache/mathidex/deps/<clé>/` (ou `MATHIDEX_DEPS_DIR`) ;
- s'il n'existe pas, le script y fait un `npm ci` une seule fois (dans un dossier temporaire
  renommé à la fin, pour que deux sessions simultanées ne voient jamais d'installation à
  moitié faite) ;
- le `node_modules` du worktree devient une **jonction** vers ce dossier (pas de droits
  administrateur sous Windows) ;
- un worktree qui modifie ses dépendances passe d'abord en `npm run deps -- --local`
  (`npm ci` local), pour qu'un `npm install` n'écrive jamais dans le dossier partagé ;
- **ajouté le 2026-12-27** : un dossier partagé incomplet (inventaire `.package-lock.json` de
  npm absent, ou un paquet cité manquant) est réinstallé par `npm run deps` ;
- **ajouté le 2026-12-27** : `npm run deps -- --delier` retire la jonction seule, à lancer
  **avant** `git worktree remove` ;
- `npm run deps -- --nettoyer` supprime les dossiers qu'aucun worktree n'utilise plus.

La CI et le dossier principal peuvent garder `npm ci` : rien ne change pour eux.

## Conséquences

- Un nouveau worktree au même lockfile est prêt en quelques secondes, sans réinstaller.
- Les caches que des outils rangent dans `node_modules` (ex. `.vite`) sont communs aux
  worktrees qui partagent le dossier ; sans conséquence pour les tests et le build.
- `npm install <paquet>` à travers une jonction modifierait le dossier de tout le monde :
  il faut passer par `--local` avant (rappelé par l'aide du script et le README).
- Sous Windows, `git worktree remove --force` **traverse la jonction et vide le dossier
  partagé** (reproduit avec git 2.45.2 ; `rm -rf` de Git Bash et `Remove-Item` ne le font
  pas). La panne ne se voit pas : Node se rabat sur le `node_modules` du dossier principal.
  D'où `--delier`, et la réinstallation au `npm run deps` suivant en cas d'oubli.
- Les anciens dossiers s'accumulent jusqu'à un `--nettoyer`.
