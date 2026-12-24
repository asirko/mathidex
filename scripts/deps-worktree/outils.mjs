// Fonctions pures de `npm run deps` (ADR 0030) : un `node_modules` partagé par version du
// lockfile, relié à chaque worktree par une jonction.
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';

export const AIDE = `Usage : npm run deps [-- <option>]

Sans option : relie ./node_modules au node_modules partagé qui correspond au
package-lock.json (et l'installe une seule fois s'il n'existe pas encore).

Options :
  --remplacer  supprime d'abord un node_modules local (vrai dossier) pour le partager
  --local      supprime la jonction et fait un npm ci local, à faire AVANT de modifier
               les dépendances (npm install …), pour ne pas toucher au dossier partagé
  --nettoyer   supprime les dossiers partagés qu'aucun worktree n'utilise plus
  --aide       affiche cette aide

Dossier partagé : ~/.cache/mathidex/deps, ou la variable MATHIDEX_DEPS_DIR.`;

export class ErreurUsage extends Error {}

const OPTIONS = new Set(['--remplacer', '--local', '--nettoyer', '--aide']);

/** Lit les options de la ligne de commande ; une seule à la fois. */
export function analyserArguments(args) {
  for (const a of args) {
    if (!OPTIONS.has(a)) throw new ErreurUsage(`Option inconnue : ${a}\n\n${AIDE}`);
  }
  if (args.length > 1) throw new ErreurUsage(`Une seule option à la fois.\n\n${AIDE}`);
  return { mode: args.length ? args[0].slice(2) : 'relier' };
}

/**
 * Clé d'un dossier partagé : empreinte du lockfile, plus la plateforme, l'architecture et
 * la version majeure de Node, car certains paquets embarquent des binaires natifs.
 */
export function cleDeps({ lock, plateforme, arch, versionNode }) {
  const empreinte = createHash('sha256').update(lock).digest('hex').slice(0, 16);
  const majeure = String(versionNode).replace(/^v/, '').split('.')[0];
  return `${empreinte}-${plateforme}-${arch}-node${majeure}`;
}

/** Racine des dossiers partagés, hors du dépôt. */
export function racineDeps({ env, home }) {
  return env.MATHIDEX_DEPS_DIR ? resolve(env.MATHIDEX_DEPS_DIR) : join(home, '.cache', 'mathidex', 'deps');
}

/** Compare deux chemins comme le fait Windows (casse et séparateurs ignorés). */
export function memeChemin(a, b) {
  const norm = (p) => resolve(p).replace(/[\\/]+$/, '').toLowerCase();
  return norm(a) === norm(b);
}

/**
 * Décide quoi faire du ./node_modules du worktree en mode « relier ».
 * `local` : 'absent' | 'jonction' | 'dossier' ; `cibleActuelle` : cible de la jonction.
 * Retourne la liste ordonnée des actions : 'retirer-jonction', 'supprimer-dossier',
 * 'installer-partage', 'creer-jonction', ou 'refuser' (dossier local sans --remplacer).
 */
export function planRelier({ local, cibleActuelle, cibleAttendue, partagePret, remplacer }) {
  if (local === 'jonction' && partagePret && memeChemin(cibleActuelle, cibleAttendue)) return [];
  if (local === 'dossier' && !remplacer) return ['refuser'];
  const actions = [];
  if (!partagePret) actions.push('installer-partage');
  if (local === 'jonction') actions.push('retirer-jonction');
  if (local === 'dossier') actions.push('supprimer-dossier');
  actions.push('creer-jonction');
  return actions;
}

/** Dossiers partagés qu'aucune jonction n'utilise (noms relatifs à la racine). */
export function dossiersInutilises({ dossiers, ciblesUtilisees, racine }) {
  return dossiers.filter(
    (d) => !d.startsWith('.') && !ciblesUtilisees.some((c) => memeChemin(c, join(racine, d, 'node_modules'))),
  );
}

/** Chemins des worktrees dans la sortie de `git worktree list --porcelain`. */
export function cheminsWorktrees(porcelain) {
  return porcelain
    .split(/\r?\n/)
    .filter((l) => l.startsWith('worktree '))
    .map((l) => l.slice('worktree '.length));
}
