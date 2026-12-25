// Journal des nouveautés et version du front, tirés de l'historique git (ADR 0037).
//
//   node scripts/nouveautes.mjs                 génère src/app/core/nouveautes/journal.ts
//   node scripts/nouveautes.mjs --ngsw <chemin> fige le timestamp de ngsw.json (après le build)
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

import {
  CHEMINS_FRONT,
  FORMAT_LOG,
  analyserLog,
  entreesJournal,
  genererModule,
  horodaterNgsw,
  versionFront,
} from './nouveautes/journal.mjs';

const CIBLE = 'src/app/core/nouveautes/journal.ts';

function git(...args) {
  const r = spawnSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(r.stderr || `git ${args.join(' ')} a échoué`);
  return r.stdout;
}

function lireHistorique() {
  try {
    const commits = analyserLog(git('log', `--format=${FORMAT_LOG}`, 'HEAD'));
    const [dernierFront] = analyserLog(
      git('log', '-1', `--format=${FORMAT_LOG}`, 'HEAD', '--', ...CHEMINS_FRONT),
    );
    return { commits, version: versionFront(dernierFront, commits) };
  } catch (e) {
    console.warn(`Historique git illisible, version « dev » : ${e.message.trim()}`);
    return { commits: [], version: null };
  }
}

const { commits, version } = lireHistorique();
const iNgsw = process.argv.indexOf('--ngsw');

if (iNgsw !== -1) {
  const chemin = process.argv[iNgsw + 1];
  if (!chemin) {
    console.error('Usage : node scripts/nouveautes.mjs --ngsw <chemin de ngsw.json>');
    process.exit(1);
  }
  if (!existsSync(chemin)) {
    // Build sans service worker (configuration development) : rien à figer.
    console.warn(`Pas de ngsw.json à dater : ${chemin}`);
  } else if (version) {
    writeFileSync(chemin, horodaterNgsw(readFileSync(chemin, 'utf8'), version.date));
    console.log(`ngsw.json daté de la version du front : ${version.libelle}`);
  }
} else {
  const source = genererModule(version, entreesJournal(commits));
  // N'écrit que si le contenu change : évite de relancer `ng serve` pour rien.
  if (!existsSync(CIBLE) || readFileSync(CIBLE, 'utf8') !== source) writeFileSync(CIBLE, source);
  console.log(`Version du front : ${version?.libelle ?? 'dev'}`);
}
