// Génère src/environments/firebase-config.ts (ignoré par git, voir ADR 0014).
// La clé API vient de la variable d'environnement FIREBASE_API_KEY, ou du fichier .env
// (ignoré par git). Aucune clé API ne doit jamais être versionnée.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

import { FICHIER_ETAT, portsApp } from './emulateurs/ports.mjs';

const CIBLE = 'src/environments/firebase-config.ts';
const CLE_EMULATEURS = 'cle-absente-emulateurs-uniquement';

function lireEnvLocal() {
  if (!existsSync('.env')) return undefined;
  const ligne = readFileSync('.env', 'utf8')
    .split(/\r?\n/)
    .find((l) => l.startsWith('FIREBASE_API_KEY='));
  return ligne?.slice('FIREBASE_API_KEY='.length).trim() || undefined;
}

let apiKey = process.env.FIREBASE_API_KEY?.trim() || lireEnvLocal();

if (!apiKey) {
  // Un build déployable (CI hors pull request) doit avoir la vraie clé.
  if (process.env.CI && process.env.GITHUB_EVENT_NAME !== 'pull_request') {
    console.error('FIREBASE_API_KEY manquante : ajoutez le secret GitHub FIREBASE_API_KEY.');
    process.exit(1);
  }
  console.warn(
    `FIREBASE_API_KEY absente : clé factice, l'appli ne fonctionnera qu'avec les émulateurs.`,
  );
  apiKey = CLE_EMULATEURS;
}

// Ports des émulateurs de cette copie du dépôt (ADR 0029), choisis par npm run emulators.
let etatEmulateurs = null;
try {
  etatEmulateurs = JSON.parse(readFileSync(FICHIER_ETAT, 'utf8'));
} catch {
  // Pas encore lancés ici : ports de base.
}
const ports = portsApp(etatEmulateurs);

const contenu = `// Fichier GÉNÉRÉ par scripts/firebase-config.mjs — ne pas modifier, ne jamais committer.
import { FirebaseOptions } from 'firebase/app';

export const firebaseConfig: FirebaseOptions = {
  apiKey: ${JSON.stringify(apiKey)},
  authDomain: 'mathidex-5c8e4.firebaseapp.com',
  projectId: 'mathidex-5c8e4',
  storageBucket: 'mathidex-5c8e4.firebasestorage.app',
  messagingSenderId: '692071303943',
  appId: '1:692071303943:web:41eaf694323cc7e3c813a2',
};

/** Ports des émulateurs Auth et Firestore de cette copie du dépôt (ADR 0029). */
export const portsEmulateurs = { auth: ${ports.auth}, firestore: ${ports.firestore} };
`;

writeFileSync(CIBLE, contenu);
