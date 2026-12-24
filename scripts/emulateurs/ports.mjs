// Ports des émulateurs Firebase par worktree (ADR 0029) : fonctions pures.
// Chaque copie du dépôt prend un « créneau » : les ports de base décalés de 0, 10, 20…
// Les plages restent disjointes tant que le décalage est inférieur à 100.

/** Ports de base (décalage 0), ceux de firebase.json. */
export const PORTS_BASE = Object.freeze({
  auth: 9099,
  firestore: 8080,
  hosting: 5000,
  ui: 4000,
  hub: 4400,
  logging: 4500,
});

export const PAS = 10;
export const CRENEAUX = 10;

/** Fichier (ignoré par git) des ports choisis et des processus lancés. */
export const FICHIER_ETAT = '.emulateurs.json';
/** Config Firebase dérivée (ignorée par git), passée à `firebase --config`. */
export const FICHIER_CONFIG = 'firebase.emulateurs.json';
/** Config dérivée de `exec` (tests des règles), distincte pour ne pas gêner `demarrer`. */
export const FICHIER_CONFIG_EXEC = 'firebase.emulateurs-exec.json';

/** Ports d'un décalage. */
export function portsPour(decalage) {
  if (!Number.isInteger(decalage) || decalage < 0 || decalage >= PAS * CRENEAUX) {
    throw new Error(`Décalage invalide : ${decalage} (entier de 0 à ${PAS * CRENEAUX - 1}).`);
  }
  return Object.fromEntries(Object.entries(PORTS_BASE).map(([nom, p]) => [nom, p + decalage]));
}

/** Décalages à essayer : celui imposé, sinon le précédent puis 0, 10, 20… */
export function decalagesCandidats({ impose = null, precedent = null } = {}) {
  if (impose !== null) return [impose];
  const tous = Array.from({ length: CRENEAUX }, (_, i) => i * PAS);
  return precedent !== null && tous.includes(precedent)
    ? [precedent, ...tous.filter((d) => d !== precedent)]
    : tous;
}

/** `EMULATEURS_DECALAGE` (variable ou `.env`) ; `null` si absent. */
export function lireDecalageImpose(env, contenuEnv = '') {
  const ligne = contenuEnv
    .split(/\r?\n/)
    .find((l) => l.startsWith('EMULATEURS_DECALAGE='));
  const brut = env.EMULATEURS_DECALAGE?.trim() || ligne?.slice('EMULATEURS_DECALAGE='.length).trim();
  if (!brut) return null;
  const decalage = Number(brut);
  portsPour(decalage); // valide
  return decalage;
}

/** firebase.json avec les ports des émulateurs remplacés (le reste intact). */
export function configAvecPorts(config, ports) {
  const emulateurs = { ...config.emulators };
  for (const nom of ['auth', 'firestore', 'hosting', 'hub', 'logging']) {
    emulateurs[nom] = { ...emulateurs[nom], port: ports[nom] };
  }
  emulateurs.ui = { ...emulateurs.ui, port: ports.ui };
  return { ...config, emulators: emulateurs };
}

/**
 * PID qui écoutent sur `ports`, d'après `netstat -ano` (Windows) :
 * `  TCP    127.0.0.1:8080    0.0.0.0:0    LISTENING    1234`.
 */
export function pidsNetstat(texte, ports) {
  const voulus = new Set(ports.map(Number));
  const pids = new Set();
  for (const ligne of texte.split(/\r?\n/)) {
    const m = ligne.trim().match(/^TCP\s+(\S+):(\d+)\s+\S+\s+LISTENING\s+(\d+)$/i);
    if (m && voulus.has(Number(m[2]))) pids.add(Number(m[3]));
  }
  return [...pids].filter((p) => p > 0);
}

/** PID d'après `lsof -nP -iTCP -sTCP:LISTEN -Fpn` (macOS, Linux). */
export function pidsLsof(texte, ports) {
  const voulus = new Set(ports.map(Number));
  const pids = new Set();
  let pid = null;
  for (const ligne of texte.split(/\r?\n/)) {
    if (ligne.startsWith('p')) pid = Number(ligne.slice(1));
    else if (ligne.startsWith('n') && pid) {
      const port = Number(ligne.slice(ligne.lastIndexOf(':') + 1));
      if (voulus.has(port)) pids.add(pid);
    }
  }
  return [...pids];
}

/** Ports utiles à l'app, au seed et aux tests (Auth et Firestore). */
export function portsApp(etat) {
  const ports = etat?.ports ?? PORTS_BASE;
  return { auth: ports.auth, firestore: ports.firestore };
}
