// Émulateurs Firebase sur des ports propres à cette copie du dépôt (ADR 0029).
//
//   node scripts/emulateurs.mjs demarrer [options firebase]   npm run emulators
//   node scripts/emulateurs.mjs exec [--only x] "<commande>"   npm run test:rules
//   node scripts/emulateurs.mjs arreter                        npm run emulators:stop
//   node scripts/emulateurs.mjs ports                          npm run emulators:ports
//
// Le premier créneau libre (décalage 0, 10, 20…) est retenu dans .emulateurs.json avec les
// PID des émulateurs : `arreter` ne tue que ceux-là, même si leur parent a disparu (le
// java.exe de Firestore survit sinon sous Windows). EMULATEURS_DECALAGE impose un créneau.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';

import {
  FICHIER_CONFIG,
  FICHIER_CONFIG_EXEC,
  FICHIER_ETAT,
  configAvecPorts,
  decalagesCandidats,
  lireDecalageImpose,
  pidsLsof,
  pidsNetstat,
  portsPour,
} from './emulateurs/ports.mjs';

const WINDOWS = process.platform === 'win32';
const FIREBASE = createRequire(import.meta.url).resolve('firebase-tools/lib/bin/firebase.js');

function lireEtat() {
  try {
    return JSON.parse(readFileSync(FICHIER_ETAT, 'utf8'));
  } catch {
    return null;
  }
}

function ecrireEtat(etat) {
  writeFileSync(FICHIER_ETAT, `${JSON.stringify(etat, null, 2)}\n`);
}

/** Vrai si personne n'écoute sur `port` (IPv4 et, s'il existe, IPv6 local). */
function portLibre(port, hote) {
  return new Promise((resoudre) => {
    const serveur = createServer();
    serveur.once('error', (e) => resoudre(e.code === 'EADDRNOTAVAIL' || e.code === 'EAFNOSUPPORT'));
    serveur.listen({ port, host: hote, exclusive: true }, () => serveur.close(() => resoudre(true)));
  });
}

async function creneauLibre(ports) {
  for (const port of Object.values(ports)) {
    if (!(await portLibre(port, '127.0.0.1')) || !(await portLibre(port, '::1'))) return false;
  }
  return true;
}

/**
 * Choisit le créneau et écrit la config dérivée ; renvoie les ports. `persister` retient le
 * créneau dans l'état (`demarrer`) ; `exec` a sa propre config et ne touche pas à l'état,
 * pour ne pas gêner des émulateurs déjà lancés ici.
 */
async function preparer({ persister, fichierConfig }) {
  const contenuEnv = existsSync('.env') ? readFileSync('.env', 'utf8') : '';
  const impose = lireDecalageImpose(process.env, contenuEnv);
  const precedent = persister ? (lireEtat()?.decalage ?? null) : null;
  for (const decalage of decalagesCandidats({ impose, precedent })) {
    const ports = portsPour(decalage);
    if (await creneauLibre(ports)) {
      const config = JSON.parse(readFileSync('firebase.json', 'utf8'));
      writeFileSync(fichierConfig, `${JSON.stringify(configAvecPorts(config, ports), null, 2)}\n`);
      if (persister) ecrireEtat({ decalage, ports, pids: [] });
      console.error(
        `Émulateurs, décalage ${decalage} : Auth ${ports.auth}, Firestore ${ports.firestore}, UI ${ports.ui}.`,
      );
      return ports;
    }
    if (impose !== null) {
      throw new Error(`Le décalage imposé ${decalage} est occupé (EMULATEURS_DECALAGE).`);
    }
  }
  throw new Error('Aucun créneau de ports libre : arrêtez des émulateurs (npm run emulators:stop).');
}

/** PID en écoute sur ces ports. */
function pidsEnEcoute(ports) {
  const liste = Object.values(ports);
  try {
    if (WINDOWS) return pidsNetstat(execFileSync('netstat', ['-ano'], { encoding: 'utf8' }), liste);
    return pidsLsof(
      execFileSync('lsof', ['-nP', '-iTCP', '-sTCP:LISTEN', '-Fpn'], { encoding: 'utf8' }),
      liste,
    );
  } catch {
    return []; // lsof sort en erreur quand rien n'écoute
  }
}

function tuer(pid) {
  try {
    if (WINDOWS) execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(pid, 'SIGTERM');
    return true;
  } catch {
    return false; // déjà arrêté
  }
}

/** Arrête les émulateurs de cette copie : PID retenus et toujours en écoute sur nos ports. */
function arreter({ silencieux = false } = {}) {
  const etat = lireEtat();
  if (!etat) {
    if (!silencieux) console.error(`Aucun émulateur lancé ici (${FICHIER_ETAT} absent).`);
    return;
  }
  const retenus = new Set(etat.pids ?? []);
  const cibles = pidsEnEcoute(etat.ports).filter((p) => retenus.has(p));
  for (const pid of cibles) tuer(pid);
  ecrireEtat({ ...etat, pids: [] });
  if (!silencieux) {
    console.error(cibles.length ? `Arrêtés : PID ${cibles.join(', ')}.` : 'Rien à arrêter.');
  }
}

/** Relève les PID dès que Auth et Firestore écoutent (au plus 2 min). */
function releverPids(ports, enfant) {
  const debut = Date.now();
  const minuteur = setInterval(() => {
    const pids = pidsEnEcoute(ports);
    const etat = lireEtat();
    if (etat) ecrireEtat({ ...etat, pids: [...new Set([enfant.pid, ...pids])] });
    const prets = pidsEnEcoute({ a: ports.auth }).length && pidsEnEcoute({ f: ports.firestore }).length;
    if (prets || Date.now() - debut > 120_000) clearInterval(minuteur);
  }, 2000);
  return minuteur;
}

function lancerFirebase(args, fichierConfig) {
  return spawn(process.execPath, [FIREBASE, ...args, '--config', fichierConfig], {
    stdio: 'inherit',
  });
}

async function demarrer(args) {
  // Orphelins d'un lancement précédent ici (tâche tuée) : on libère d'abord notre créneau.
  arreter({ silencieux: true });
  const ports = await preparer({ persister: true, fichierConfig: FICHIER_CONFIG });
  const enfant = lancerFirebase(['emulators:start', ...args], FICHIER_CONFIG);
  const minuteur = releverPids(ports, enfant);
  let fin = false;
  const terminer = (code) => {
    if (fin) return;
    fin = true;
    clearInterval(minuteur);
    // Laisse l'export (--export-on-exit) se faire, puis nettoie ce qui reste.
    setTimeout(() => {
      arreter({ silencieux: true });
      process.exit(code ?? 0);
    }, enfant.exitCode === null ? 15_000 : 0);
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
    process.on(signal, () => {
      if (enfant.exitCode === null) enfant.kill('SIGINT');
      terminer(0);
    });
  }
  enfant.on('exit', (code) => terminer(code));
}

async function executer(args) {
  await preparer({ persister: false, fichierConfig: FICHIER_CONFIG_EXEC });
  const enfant = lancerFirebase(['emulators:exec', ...args], FICHIER_CONFIG_EXEC);
  enfant.on('exit', (code) => process.exit(code ?? 1));
}

const [commande, ...args] = process.argv.slice(2);
try {
  switch (commande) {
    case 'demarrer':
      await demarrer(args);
      break;
    case 'exec':
      await executer(args);
      break;
    case 'arreter':
      arreter();
      break;
    case 'ports':
      console.log(JSON.stringify(lireEtat()?.ports ?? portsPour(0), null, 2));
      break;
    default:
      console.error('Usage : node scripts/emulateurs.mjs demarrer|exec|arreter|ports');
      process.exit(1);
  }
} catch (erreur) {
  console.error(erreur.message);
  process.exit(1);
}
