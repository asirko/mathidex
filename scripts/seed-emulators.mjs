// Remplit les émulateurs Auth et Firestore avec des données de test FICTIVES (E4-03).
// À lancer pendant `npm run emulators` : `npm run emulators:seed`. Idempotent.
// Passe par les API REST des émulateurs (jeton `owner` : règles ignorées), sans dépendance.
// N'écrit jamais dans le vrai projet : seules les adresses localhost sont utilisées.
import { readFileSync } from 'node:fs';

import { FICHIER_ETAT, portsApp } from './emulateurs/ports.mjs';

const PROJET = JSON.parse(readFileSync('.firebaserc', 'utf8')).projects.default;
// Ports de cette copie du dépôt (ADR 0029), choisis par npm run emulators.
let etat = null;
try {
  etat = JSON.parse(readFileSync(FICHIER_ETAT, 'utf8'));
} catch {
  // Pas de fichier d'état : ports de base.
}
const ports = portsApp(etat);
const AUTH = `http://127.0.0.1:${ports.auth}`;
const FIRESTORE = `http://127.0.0.1:${ports.firestore}`;
const ENTETES = { 'Content-Type': 'application/json', Authorization: 'Bearer owner' };

/** Comptes de test : adresses @example.com réservées, aucune vraie personne. */
const COMPTES = [
  { uid: 'test-proprietaire', email: 'proprietaire@example.com', nom: 'Propriétaire Test' },
  { uid: 'test-lecteur', email: 'lecteur@example.com', nom: 'Lecteur Test' },
  // Absent de allowedUsers : doit voir le message « compte non autorisé ».
  { uid: 'test-intrus', email: 'intrus@example.com', nom: 'Intrus Test' },
];
const AUTORISES = ['proprietaire@example.com', 'lecteur@example.com'];
const COLLECTION = {
  id: 'demo',
  name: 'Démo',
  members: { 'test-proprietaire': 'owner', 'test-lecteur': 'viewer' },
};

async function appeler(url, options) {
  const reponse = await fetch(url, { headers: ENTETES, ...options });
  if (!reponse.ok) {
    throw new Error(`${options.method} ${url} : ${reponse.status} ${await reponse.text()}`);
  }
  return reponse;
}

/** Comptes Google simulés, proposés par la popup de l'émulateur Auth. */
async function creerComptes() {
  await appeler(
    `${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJET}/accounts:batchCreate`,
    {
      method: 'POST',
      body: JSON.stringify({
        allowOverwrite: true,
        users: COMPTES.map(({ uid, email, nom }) => ({
          localId: uid,
          email,
          emailVerified: true,
          displayName: nom,
          providerUserInfo: [
            { providerId: 'google.com', rawId: `google-${uid}`, email, displayName: nom },
          ],
        })),
      }),
    },
  );
}

/** Document Firestore au format REST (chaînes et maps de chaînes uniquement). */
function champs(objet) {
  return Object.fromEntries(
    Object.entries(objet).map(([cle, valeur]) => [
      cle,
      typeof valeur === 'string'
        ? { stringValue: valeur }
        : { mapValue: { fields: champs(valeur) } },
    ]),
  );
}

async function ecrire(chemin, donnees) {
  const url = `${FIRESTORE}/v1/projects/${PROJET}/databases/(default)/documents/${chemin}`;
  await appeler(url, { method: 'PATCH', body: JSON.stringify({ fields: champs(donnees) }) });
}

try {
  await creerComptes();
  for (const email of AUTORISES) await ecrire(`allowedUsers/${encodeURIComponent(email)}`, {});
  const { id, ...collection } = COLLECTION;
  await ecrire(`collections/${id}`, collection);
} catch (erreur) {
  console.error(
    `Seed impossible (les émulateurs tournent-ils ? npm run emulators)\n${erreur.message}`,
  );
  process.exit(1);
}

console.log(`Émulateurs remplis (projet ${PROJET}) :`);
for (const { email } of COMPTES) {
  console.log(`  ${email.padEnd(26)} ${AUTORISES.includes(email) ? 'autorisé' : 'NON autorisé'}`);
}
console.log(
  `  collection « ${COLLECTION.name} » (collections/${COLLECTION.id}) : propriétaire + lecteur`,
);
