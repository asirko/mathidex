// `npm run banc` (E3-16, ADR 0033) : banc d'essai ouvert au téléphone ou à la tablette.
// Lance le récepteur local (photos et évaluations écrites dans `dataset/`), puis le serveur
// de développement sur le réseau local, avec un proxy `/banc-api` vers le récepteur.
import { spawn, spawnSync } from 'node:child_process';
import { createServer as serveurHttp } from 'node:http';
import { createRequire } from 'node:module';
import { createServer as serveurTcp } from 'node:net';
import { networkInterfaces } from 'node:os';
import path from 'node:path';

import { creerGestionnaire } from './banc/recepteur.mjs';
import { adressesLocales, premierPortLibre } from './banc/reseau.mjs';

const RACINE = process.cwd();
const NG = createRequire(import.meta.url).resolve('@angular/cli/bin/ng.js');

function portLibre(port, hote) {
  return new Promise((resoudre) => {
    const s = serveurTcp();
    s.once('error', (e) => resoudre(e.code === 'EADDRNOTAVAIL' || e.code === 'EAFNOSUPPORT'));
    s.listen({ port, host: hote, exclusive: true }, () => s.close(() => resoudre(true)));
  });
}

const config = spawnSync(process.execPath, ['scripts/firebase-config.mjs'], { stdio: 'inherit' });
if (config.status !== 0) process.exit(config.status ?? 1);

const portRecepteur = await premierPortLibre(4310, (p) => portLibre(p, '127.0.0.1'));
// `npm start` n'écoute que sur localhost : vérifier aussi ces adresses-là.
const portApp = await premierPortLibre(
  4200,
  async (p) => (await portLibre(p, '0.0.0.0')) && (await portLibre(p, '127.0.0.1')) && (await portLibre(p, '::1')),
);

const recepteur = serveurHttp(creerGestionnaire(RACINE, (m) => console.log(`[banc] ${m}`)));
recepteur.listen(portRecepteur, '127.0.0.1');

const ng = spawn(
  process.execPath,
  [
    NG,
    'serve',
    '--host',
    '0.0.0.0',
    '--port',
    String(portApp),
    '--proxy-config',
    path.join('scripts', 'banc', 'proxy.mjs'),
  ],
  { stdio: 'inherit', env: { ...process.env, BANC_PORT: String(portRecepteur) } },
);

const adresses = adressesLocales(networkInterfaces());
console.log(
  [
    '',
    "[banc] Banc d'essai : photos et évaluations écrites dans dataset/.",
    `[banc] Sur ce PC        : http://localhost:${portApp}/ocr-bench`,
    ...adresses.map((a) => `[banc] Téléphone/tablette : http://${a}:${portApp}/ocr-bench`),
    '[banc] (même Wi-Fi que le PC ; autoriser Node.js dans le pare-feu Windows si besoin)',
    '',
  ].join('\n'),
);

function arreter() {
  recepteur.close();
  if (!ng.killed) ng.kill();
}
process.on('SIGINT', arreter);
process.on('SIGTERM', arreter);
ng.on('exit', (code) => {
  recepteur.close();
  process.exit(code ?? 0);
});
