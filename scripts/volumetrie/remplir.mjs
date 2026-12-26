// Remplit l'émulateur Firestore avec une collection FICTIVE de N lignes (banc de volumétrie).
// À lancer pendant `npm run emulators`, après `npm run emulators:seed` (comptes de test) :
//   node scripts/volumetrie/remplir.mjs 10000
// Crée `collections/vol-<N>` (Propriétaire Test : owner) et ses N cartes, faites de vraies
// cartes TCGdex (images réelles). N'écrit jamais dans le vrai projet : localhost uniquement.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { FICHIER_ETAT, portsApp } from '../emulateurs/ports.mjs';
import { genererCollection } from './generer.mjs';

const n = Number(process.argv[2]);
if (!Number.isInteger(n) || n < 1) {
  console.error('Usage : node scripts/volumetrie/remplir.mjs <nombre de lignes>');
  process.exit(1);
}

const PROJET = JSON.parse(readFileSync('.firebaserc', 'utf8')).projects.default;
let etat = null;
try {
  etat = JSON.parse(readFileSync(FICHIER_ETAT, 'utf8'));
} catch {
  // Ports de base.
}
const BASE = `http://127.0.0.1:${portsApp(etat).firestore}/v1/projects/${PROJET}/databases/(default)/documents`;
const ENTETES = { 'Content-Type': 'application/json', Authorization: 'Bearer owner' };
const PROPRIETAIRE = 'test-proprietaire';

/** Index des cartes françaises de TCGdex, gardé en cache local (ignoré par git). */
async function reserveTcgdex() {
  const fichier = 'perf/.cache/cartes-fr.json';
  if (!existsSync(fichier)) {
    mkdirSync('perf/.cache', { recursive: true });
    const reponse = await fetch('https://api.tcgdex.net/v2/fr/cards');
    writeFileSync(fichier, await reponse.text());
  }
  return JSON.parse(readFileSync(fichier, 'utf8'))
    // Cartes papier avec image : TCG Pocket (A1, P-A, B1…) est un jeu mobile.
    .filter((c) => c.image && !/^(A\d|P-A|B\d)/.test(c.id))
    .map((c) => {
      const setId = c.id.slice(0, c.id.lastIndexOf('-'));
      return { id: c.id, setId, localId: c.localId, name: c.name, image: c.image };
    });
}

/** Valeur JS → valeur REST Firestore. */
function valeur(v) {
  if (v === null) return { nullValue: null };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: v.length ? { values: v.map(valeur) } : {} };
  return { mapValue: { fields: champs(v) } };
}

function champs(objet) {
  return Object.fromEntries(Object.entries(objet).map(([k, v]) => [k, valeur(v)]));
}

async function commit(ecritures) {
  const reponse = await fetch(`${BASE}:commit`, {
    method: 'POST',
    headers: ENTETES,
    body: JSON.stringify({ writes: ecritures }),
  });
  if (!reponse.ok) throw new Error(`commit : ${reponse.status} ${await reponse.text()}`);
}

const nomDoc = (chemin) => `projects/${PROJET}/databases/(default)/documents/${chemin}`;

const reserveComplete = await reserveTcgdex();
// Environ 60 % de cartes distinctes, comme dans le banc Node.
const reserve = reserveComplete.slice(0, Math.min(reserveComplete.length, Math.round(n * 0.6)));
const id = `vol-${n}`;
await commit([
  {
    update: {
      name: nomDoc(`collections/${id}`),
      fields: champs({
        name: `Volumétrie ${n}`,
        members: { [PROPRIETAIRE]: 'owner' },
        memberNames: { [PROPRIETAIRE]: 'Propriétaire Test' },
      }),
    },
  },
]);
const lignes = genererCollection(n, { reserve });
for (let i = 0; i < lignes.length; i += 500) {
  await commit(
    lignes.slice(i, i + 500).map((l) => ({
      update: { name: nomDoc(`collections/${id}/cards/${l.id}`), fields: champs(l.donnees) },
    })),
  );
}
const distinctes = new Set(lignes.map((l) => l.donnees.tcgdexId)).size;
console.log(`collections/${id} : ${n} lignes, ${distinctes} cartes distinctes.`);
