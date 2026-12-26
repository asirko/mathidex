// Fonctions pures du journal des nouveautés (ADR 0037), utilisées par scripts/nouveautes.mjs.

/**
 * Chemins dont un changement modifie l'app servie. Un commit qui n'en touche aucun (doc,
 * scripts, CI, règles Firestore) ne change pas la version du front.
 */
export const CHEMINS_FRONT = [
  'src',
  'public',
  'angular.json',
  'ngsw-config.json',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'tsconfig.app.json',
  'scripts/firebase-config.mjs',
  'scripts/nouveautes.mjs',
  'scripts/nouveautes/journal.mjs',
];

/** Nombre d'entrées gardées dans le journal embarqué dans l'app. */
export const ENTREES_MAX = 30;

/** Format passé à `git log --format` : champs séparés par US, commits par RS. */
export const FORMAT_LOG = '%H%x1f%cI%x1f%B%x1e';

const LIGNE_NOUVEAUTE = /^\s*Nouveaut[ée]s?\s*:\s*(.+?)\s*$/i;

/**
 * Lignes `Nouveauté : …` d'un message de commit, dans l'ordre, chacune avec une majuscule :
 * chaque ligne est une phrase de la modale, même écrite en minuscule dans le commit (des
 * commits déjà poussés l'ont été, et on ne réécrit pas l'historique de `main`).
 */
export function extraireNouveautes(message) {
  return message
    .split(/\r?\n/)
    .map((ligne) => LIGNE_NOUVEAUTE.exec(ligne)?.[1])
    .filter((texte) => !!texte)
    .map((texte) => texte.charAt(0).toLocaleUpperCase('fr-FR') + texte.slice(1));
}

/** Commits d'une sortie `git log --format=FORMAT_LOG`, dates en ISO UTC. */
export function analyserLog(sortie) {
  return sortie
    .split('\x1e')
    .map((bloc) => bloc.replace(/^\s+/, ''))
    .filter((bloc) => bloc.length > 0)
    .map((bloc) => {
      const [sha, date, message = ''] = bloc.split('\x1f');
      return { sha, date: new Date(date).toISOString(), nouveautes: extraireNouveautes(message) };
    });
}

/** Entrées du journal : les commits porteurs de nouveautés, du plus récent au plus ancien. */
export function entreesJournal(commits, max = ENTREES_MAX) {
  return commits
    .filter((c) => c.nouveautes.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, max)
    .map((c) => ({ date: c.date, textes: c.nouveautes }));
}

/** « 25/12 14:03 · abc1234 », à l'heure de Paris. */
export function libelleVersion(sha, dateIso) {
  const parties = Object.fromEntries(
    new Intl.DateTimeFormat('fr-FR', {
      timeZone: 'Europe/Paris',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(dateIso))
      .map((p) => [p.type, p.value]),
  );
  return `${parties.day}/${parties.month} ${parties.hour}:${parties.minute} · ${sha.slice(0, 7)}`;
}

/**
 * Version du front : le plus récent entre le dernier commit qui touche le front et le
 * dernier commit porteur d'une nouveauté (le journal fait partie du bundle).
 * `null` sans historique git.
 */
export function versionFront(dernierCommitFront, commits) {
  const dernierAvecNouveaute = commits
    .filter((c) => c.nouveautes.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const candidats = [dernierCommitFront, dernierAvecNouveaute].filter(Boolean);
  if (candidats.length === 0) return null;
  const retenu = candidats.sort((a, b) => b.date.localeCompare(a.date))[0];
  return { sha: retenu.sha, date: retenu.date, libelle: libelleVersion(retenu.sha, retenu.date) };
}

const VERSION_DEV = { sha: 'dev', date: null, libelle: 'dev' };

/** Source du module TypeScript généré `src/app/core/nouveautes/journal.ts`. */
export function genererModule(version, entrees) {
  return [
    '// Généré par scripts/nouveautes.mjs (ADR 0037) : ne pas modifier, ignoré par git.',
    "import type { EntreeJournal, VersionFront } from './nouveautes';",
    '',
    `export const VERSION_FRONT: VersionFront = ${JSON.stringify(version ?? VERSION_DEV)};`,
    '',
    `export const JOURNAL: readonly EntreeJournal[] = ${JSON.stringify(entrees, null, 2)};`,
    '',
  ].join('\n');
}

/**
 * `ngsw.json` avec le `timestamp` du build remplacé par la date de la version du front :
 * deux builds du même front donnent le même manifeste, donc la même version pour le
 * service worker.
 */
export function horodaterNgsw(contenu, dateIso) {
  const manifeste = JSON.parse(contenu);
  manifeste.timestamp = Date.parse(dateIso);
  return JSON.stringify(manifeste, null, 2);
}
