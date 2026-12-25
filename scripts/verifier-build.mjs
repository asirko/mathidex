// Vérifie qu'aucune trace de la connexion de test des émulateurs (ADR 0040) n'arrive dans
// le build de production. Lancé par `npm run build` (postbuild) :
//   node scripts/verifier-build.mjs dist/mathidex/browser
// Un build `--configuration development` échoue ici : c'est voulu, il ne se déploie pas.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

import { estALire, tracesDans } from './verifier-build/outils.mjs';

const dossier = process.argv[2] ?? 'dist/mathidex/browser';

function* fichiers(racine) {
  for (const entree of readdirSync(racine, { withFileTypes: true })) {
    const chemin = join(racine, entree.name);
    if (entree.isDirectory()) yield* fichiers(chemin);
    else if (estALire(entree.name)) yield chemin;
  }
}

const trouvees = [];
for (const chemin of fichiers(dossier)) {
  const traces = tracesDans(readFileSync(chemin, 'utf8'));
  if (traces.length > 0) trouvees.push(`  ${relative(dossier, chemin)} : ${traces.join(', ')}`);
}

if (trouvees.length > 0) {
  console.error(
    'Connexion de test trouvée dans le build (ADR 0040) : ce build ne doit pas être déployé.',
  );
  console.error(trouvees.join('\n'));
  process.exit(1);
}
console.log('Build vérifié : aucune trace de la connexion de test.');
