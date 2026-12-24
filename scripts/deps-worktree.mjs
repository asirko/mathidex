// `npm run deps` (ADR 0030) : au lieu d'un `npm ci` par worktree, un seul node_modules par
// version du package-lock.json, rangé hors du dépôt et relié au worktree par une jonction.
// N'utilise que Node : il tourne avant que les dépendances soient installées.
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  unlinkSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

import {
  AIDE,
  ErreurUsage,
  analyserArguments,
  cheminsWorktrees,
  cleDeps,
  dossiersInutilises,
  planRelier,
  racineDeps,
} from './deps-worktree/outils.mjs';

const ICI = resolve('node_modules');
const FICHIERS_NPM = ['package.json', 'package-lock.json', '.npmrc'];

function etatLocal(chemin) {
  let stat;
  try {
    stat = lstatSync(chemin);
  } catch {
    return { local: 'absent' };
  }
  if (!stat.isSymbolicLink()) return { local: 'dossier' };
  let cible = null;
  try {
    cible = realpathSync(chemin);
  } catch {
    // Jonction cassée : son dossier partagé a été supprimé.
  }
  return { local: 'jonction', cibleActuelle: cible };
}

/** Lance npm avec le même npm que celui qui exécute ce script quand c'est possible. */
function npm(args, cwd) {
  const viaNode = process.env.npm_execpath?.endsWith('.js');
  const r = viaNode
    ? spawnSync(process.execPath, [process.env.npm_execpath, ...args], { cwd, stdio: 'inherit' })
    : spawnSync('npm', args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) throw new Error(`npm ${args.join(' ')} a échoué (code ${r.status}) dans ${cwd}`);
}

function retirerJonction(chemin) {
  // Supprime le lien seul, jamais ce vers quoi il pointe.
  try {
    unlinkSync(chemin);
  } catch {
    rmSync(chemin);
  }
}

function installerPartage(racine, cle) {
  const final = join(racine, cle);
  const tmp = join(racine, `.tmp-${cle}-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  for (const f of FICHIERS_NPM) if (existsSync(f)) copyFileSync(f, join(tmp, f));
  console.log(`Installation partagée (une seule fois pour ce lockfile) dans ${final}`);
  try {
    npm(['ci', '--no-audit', '--no-fund'], tmp);
    renameSync(tmp, final);
  } catch (e) {
    const dejaFait = existsSync(join(final, 'node_modules'));
    rmSync(tmp, { recursive: true, force: true });
    // Une autre session a fini la même installation en même temps : on utilise la sienne.
    if (!dejaFait) throw e;
  }
}

function relier({ remplacer }) {
  const racine = racineDeps({ env: process.env, home: homedir() });
  const cle = cleDeps({
    lock: readFileSync('package-lock.json'),
    plateforme: process.platform,
    arch: process.arch,
    versionNode: process.version,
  });
  const cibleAttendue = join(racine, cle, 'node_modules');
  const etat = etatLocal(ICI);
  const actions = planRelier({
    ...etat,
    cibleAttendue,
    partagePret: existsSync(cibleAttendue),
    remplacer,
  });

  if (actions.length === 0) {
    console.log(`node_modules est déjà relié à ${cibleAttendue}`);
    return;
  }
  for (const action of actions) {
    switch (action) {
      case 'refuser':
        throw new ErreurUsage(
          'Un vrai dossier node_modules existe ici. Le supprimer pour le partager :\n' +
            '  npm run deps -- --remplacer',
        );
      case 'installer-partage':
        installerPartage(racine, cle);
        break;
      case 'retirer-jonction':
        retirerJonction(ICI);
        break;
      case 'supprimer-dossier':
        console.log('Suppression du node_modules local…');
        rmSync(ICI, { recursive: true, force: true });
        break;
      case 'creer-jonction':
        // « junction » : pas besoin de droits administrateur sous Windows ; ignoré ailleurs.
        symlinkSync(cibleAttendue, ICI, 'junction');
        console.log(`node_modules relié à ${cibleAttendue}`);
        break;
    }
  }
}

function local() {
  if (etatLocal(ICI).local === 'jonction') retirerJonction(ICI);
  npm(['ci', '--no-audit', '--no-fund'], process.cwd());
  console.log(
    'node_modules local installé : les dépendances peuvent être modifiées sans toucher au partage.\n' +
      'Une fois le lockfile commité : npm run deps -- --remplacer',
  );
}

function nettoyer() {
  const racine = racineDeps({ env: process.env, home: homedir() });
  if (!existsSync(racine)) return console.log('Aucun dossier partagé.');
  const git = spawnSync('git', ['worktree', 'list', '--porcelain'], { encoding: 'utf8' });
  if (git.status !== 0) throw new Error('git worktree list a échoué');
  const ciblesUtilisees = cheminsWorktrees(git.stdout)
    .map((w) => etatLocal(join(w, 'node_modules')))
    .filter((e) => e.local === 'jonction' && e.cibleActuelle)
    .map((e) => e.cibleActuelle);
  const dossiers = readdirSync(racine);
  const aSupprimer = dossiersInutilises({ dossiers, ciblesUtilisees, racine });
  for (const d of aSupprimer) {
    console.log(`Suppression de ${join(racine, d)}`);
    rmSync(join(racine, d), { recursive: true, force: true });
  }
  console.log(
    `${aSupprimer.length} dossier(s) supprimé(s), ${dossiers.length - aSupprimer.length} conservé(s).\n` +
      '(Seuls les worktrees de ce dépôt sont pris en compte.)',
  );
}

try {
  const { mode } = analyserArguments(process.argv.slice(2));
  if (mode === 'aide') console.log(AIDE);
  else if (mode === 'local') local();
  else if (mode === 'nettoyer') nettoyer();
  else relier({ remplacer: mode === 'remplacer' });
} catch (e) {
  console.error(e instanceof ErreurUsage ? e.message : e);
  process.exit(1);
}
