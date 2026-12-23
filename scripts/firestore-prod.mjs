// Accès à Firestore en PRODUCTION pour Claude (ADR 0027) : `npm run firestore -- …`.
// Lecture avec le compte de service `claude-lecture` (lecture seule imposée par IAM),
// écriture et suppression avec `claude-ecriture`, seulement sur accord explicite.
// Le SDK Admin ignore firestore.rules : chaque écriture affiche d'abord le document actuel.
import { existsSync, readFileSync } from 'node:fs';

import { cert, initializeApp } from 'firebase-admin/app';
import { DocumentReference, FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';

import {
  AIDE,
  COMMANDES,
  ErreurUsage,
  PROJET,
  analyserArguments,
  cheminCle,
  depuisJson,
  verifierCle,
  versJson,
} from './firestore-prod/outils.mjs';

const estDate = (v) => v instanceof Timestamp;
const estReference = (v) => v instanceof DocumentReference;
const afficher = (objet) => console.log(JSON.stringify(objet, null, 2));
const fabriques = {
  date: (d) => Timestamp.fromDate(d),
  maintenant: () => FieldValue.serverTimestamp(),
  supprimer: () => FieldValue.delete(),
};

function ouvrir(usage) {
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    throw new ErreurUsage('FIRESTORE_EMULATOR_HOST est défini : ce script vise la production.');
  }
  const fichier = cheminCle(usage);
  if (!existsSync(fichier)) {
    throw new ErreurUsage(
      `Clé de ${usage} introuvable : ${fichier}\nVoir README, « Accès de Claude à Firestore ».`,
    );
  }
  const cle = verifierCle(JSON.parse(readFileSync(fichier, 'utf8')), usage);
  const app = initializeApp({ credential: cert(cle), projectId: PROJET }, `claude-${usage}`);
  console.error(`Projet ${PROJET}, compte ${cle.client_email}`);
  return getFirestore(app);
}

async function lireDocument(db, chemin) {
  const snap = await db.doc(chemin).get();
  return snap.exists
    ? { chemin, donnees: versJson(snap.data(), estDate, estReference) }
    : { chemin, absent: true };
}

async function principal() {
  const args = analyserArguments(process.argv.slice(2));
  if (args.commande === 'aide') {
    console.log(AIDE);
    return;
  }
  const usage = COMMANDES[args.commande];
  const db = ouvrir(usage);

  if (args.commande === 'lire' && args.type === 'document') {
    afficher(await lireDocument(db, args.chemin));
    return;
  }
  if (args.commande === 'lire') {
    let requete = db.collection(args.chemin);
    if (args.ou) requete = requete.where(args.ou.champ, '==', args.ou.valeur);
    const snap = await requete.limit(args.limite).get();
    afficher({
      collection: args.chemin,
      nombre: snap.size,
      limite: args.limite,
      documents: snap.docs.map((d) => ({
        id: d.id,
        donnees: versJson(d.data(), estDate, estReference),
      })),
    });
    return;
  }

  // Écriture : on montre l'état avant, puis après.
  console.error('Avant :');
  console.error(JSON.stringify(await lireDocument(db, args.chemin), null, 2));
  const ref = db.doc(args.chemin);
  if (args.commande === 'supprimer') {
    await ref.delete();
  } else {
    const donnees = depuisJson(args.donnees, fabriques);
    await ref.set(donnees, { merge: !args.remplacer });
  }
  console.error('Après :');
  afficher(await lireDocument(db, args.chemin));
}

principal().catch((erreur) => {
  if (erreur instanceof ErreurUsage) {
    console.error(erreur.message);
  } else {
    console.error(erreur?.message ?? erreur);
  }
  process.exit(1);
});
