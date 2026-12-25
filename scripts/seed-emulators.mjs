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

/**
 * Cartes fictives de la collection « Démo » : 151 (165 officielles), dont des cartes
 * spéciales numérotées après 165 (ADR 0041), pour vérifier les vues (ADR 0040).
 */
const CARTES = [
  ['001', 'Bulbizarre', 'normal', 1],
  ['004', 'Salamèche', 'reverse', 2],
  ['025', 'Pikachu', 'normal', 3],
  ['166', 'Bulbizarre', 'holo', 1],
  ['199', 'Dracaufeu-ex', 'holo', 1],
  ['200', 'Tortank-ex', 'holo', 1],
];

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
  await ecrireChamps(chemin, champs(donnees));
}

async function ecrireChamps(chemin, fields) {
  const url = `${FIRESTORE}/v1/projects/${PROJET}/databases/(default)/documents/${chemin}`;
  await appeler(url, { method: 'PATCH', body: JSON.stringify({ fields }) });
}

/** Une carte de la collection, au format REST (modèle CLAUDE.md, ADR 0036). */
function champsCarte([localId, nom, variant, quantite]) {
  const tcgdexId = `sv03.5-${localId}`;
  return {
    tcgdexId: { stringValue: tcgdexId },
    setId: { stringValue: 'sv03.5' },
    localId: { stringValue: localId },
    name: { stringValue: nom },
    imageUrl: { stringValue: `https://assets.tcgdex.net/fr/sv/sv03.5/${localId}` },
    variant: { stringValue: variant },
    quantity: { integerValue: String(quantite) },
    addedAt: { timestampValue: '2026-12-01T10:00:00Z' },
    estimatedPrice: { nullValue: null },
    priceHistory: { arrayValue: {} },
  };
}

try {
  await creerComptes();
  for (const email of AUTORISES) await ecrire(`allowedUsers/${encodeURIComponent(email)}`, {});
  const { id, ...collection } = COLLECTION;
  await ecrire(`collections/${id}`, collection);
  // Id fixe : relancer le seed remet les mêmes cartes au lieu d'en ajouter.
  for (const carte of CARTES) {
    await ecrireChamps(`collections/${id}/cards/seed-sv03.5-${carte[0]}`, champsCarte(carte));
  }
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
console.log(`  ${CARTES.length} cartes de 151 dans « ${COLLECTION.name} », dont des spéciales`);
console.log('Connexion sans popup : http://localhost:4200/connexion?compteTest=proprietaire');
