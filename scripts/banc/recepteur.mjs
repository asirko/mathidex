// Récepteur local du banc d'essai (E3-16, ADR 0033) : reçoit une photo et son évaluation
// depuis la page `/ocr-bench`, les écrit dans le dépôt. N'écoute que sur 127.0.0.1 ; le
// téléphone y accède par le proxy `/banc-api` du serveur de développement.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const PREFIXE = '/banc-api';
/** Dossier des photos, relatif à la racine du dépôt (celui de `real-photos.ts`). */
export const DOSSIER_PHOTOS = path.join('dataset', 'photos');
/** Évaluations, relatives à la racine du dépôt ; non importées par l'application. */
export const FICHIER_EVALUATIONS = path.join('dataset', 'evaluations.json');
/** Une photo de téléphone fait 2 à 6 Mo, un tiers de plus en base64. */
export const TAILLE_MAX = 30 * 1024 * 1024;
const COMMENTAIRE_MAX = 2000;

const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** `BANC-20261224-153012.jpg`, suivi de `-2`, `-3`… si le nom est déjà pris. */
export function nomPhoto(date, extension, existe) {
  const p = (n) => String(n).padStart(2, '0');
  const base =
    `BANC-${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}` +
    `-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
  for (let i = 1; ; i++) {
    const nom = `${base}${i === 1 ? '' : `-${i}`}.${extension}`;
    if (!existe(nom)) return nom;
  }
}

/** `data:image/jpeg;base64,…` → octets et extension ; refuse tout autre contenu. */
export function decoderPhoto(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
    typeof dataUrl === 'string' ? dataUrl : '',
  );
  if (!m) throw new ErreurRequete('Photo attendue en data URL JPEG, PNG ou WebP.');
  const octets = Buffer.from(m[2], 'base64');
  if (octets.length === 0) throw new ErreurRequete('Photo vide.');
  return { octets, extension: EXTENSIONS[m[1]] };
}

/**
 * Évaluation envoyée par la page : un objet, `tcgdexId` (identifiant TCGdex ou null si la
 * carte est introuvable) et `commentaire` vérifiés ; le nom de la photo est fixé ici.
 */
export function validerEvaluation(evaluation) {
  if (!evaluation || typeof evaluation !== 'object' || Array.isArray(evaluation)) {
    throw new ErreurRequete('Évaluation attendue (objet).');
  }
  const { tcgdexId, commentaire = '' } = evaluation;
  if (tcgdexId !== null && !(typeof tcgdexId === 'string' && /^[\w.-]{1,40}$/.test(tcgdexId))) {
    throw new ErreurRequete('tcgdexId invalide.');
  }
  if (typeof commentaire !== 'string' || commentaire.length > COMMENTAIRE_MAX) {
    throw new ErreurRequete(`Commentaire : texte de ${COMMENTAIRE_MAX} caractères au plus.`);
  }
  return { ...evaluation, tcgdexId, commentaire: commentaire.trim() };
}

export class ErreurRequete extends Error {}

function lireEvaluations(racine) {
  const fichier = path.join(racine, FICHIER_EVALUATIONS);
  if (!existsSync(fichier)) return [];
  const contenu = JSON.parse(readFileSync(fichier, 'utf8'));
  return Array.isArray(contenu) ? contenu : [];
}

/** Écrit dans un fichier temporaire puis renomme : jamais de JSON à moitié écrit. */
function ecrireEvaluations(racine, evaluations) {
  const fichier = path.join(racine, FICHIER_EVALUATIONS);
  const temporaire = `${fichier}.tmp`;
  writeFileSync(temporaire, `${JSON.stringify(evaluations, null, 2)}\n`);
  renameSync(temporaire, fichier);
}

/** Enregistre une photo et son évaluation ; renvoie l'évaluation écrite. */
export function enregistrerExemple(racine, corps, maintenant = new Date()) {
  const { octets, extension } = decoderPhoto(corps?.photo);
  const evaluation = validerEvaluation(corps?.evaluation);
  const dossier = path.join(racine, DOSSIER_PHOTOS);
  mkdirSync(dossier, { recursive: true });
  const photo = nomPhoto(maintenant, extension, (nom) => existsSync(path.join(dossier, nom)));
  writeFileSync(path.join(dossier, photo), octets);
  const ecrite = { ...evaluation, photo, enregistreeLe: maintenant.toISOString() };
  ecrireEvaluations(racine, [...lireEvaluations(racine), ecrite]);
  return ecrite;
}

function lireCorps(requete) {
  return new Promise((resoudre, rejeter) => {
    const morceaux = [];
    let taille = 0;
    requete.on('data', (morceau) => {
      taille += morceau.length;
      if (taille > TAILLE_MAX) {
        rejeter(new ErreurRequete('Photo trop lourde.'));
        requete.destroy();
        return;
      }
      morceaux.push(morceau);
    });
    requete.on('end', () => {
      try {
        resoudre(JSON.parse(Buffer.concat(morceaux).toString('utf8')));
      } catch {
        rejeter(new ErreurRequete('JSON invalide.'));
      }
    });
    requete.on('error', rejeter);
  });
}

function repondre(reponse, statut, corps) {
  reponse.writeHead(statut, { 'content-type': 'application/json; charset=utf-8' });
  reponse.end(JSON.stringify(corps));
}

/**
 * Gestionnaire HTTP du récepteur, pour `http.createServer` :
 * - `GET  /banc-api/etat` : le récepteur répond, nombre d'exemples enregistrés ;
 * - `GET  /banc-api/evaluations` : toutes les évaluations (mode « Vraies photos ») ;
 * - `POST /banc-api/exemples` : `{ photo: dataUrl, evaluation }` → photo et évaluation écrites.
 */
export function creerGestionnaire(racine, journal = () => undefined) {
  return async (requete, reponse) => {
    const url = new URL(requete.url ?? '/', 'http://local');
    try {
      if (requete.method === 'GET' && url.pathname === `${PREFIXE}/etat`) {
        repondre(reponse, 200, { ok: true, exemples: lireEvaluations(racine).length });
      } else if (requete.method === 'GET' && url.pathname === `${PREFIXE}/evaluations`) {
        repondre(reponse, 200, lireEvaluations(racine));
      } else if (requete.method === 'POST' && url.pathname === `${PREFIXE}/exemples`) {
        const ecrite = enregistrerExemple(racine, await lireCorps(requete));
        journal(`Exemple enregistré : ${ecrite.photo} (${ecrite.tcgdexId ?? 'carte introuvable'})`);
        repondre(reponse, 201, ecrite);
      } else {
        repondre(reponse, 404, { erreur: 'Inconnu.' });
      }
    } catch (e) {
      const client = e instanceof ErreurRequete;
      if (!client) journal(`Erreur : ${e instanceof Error ? e.message : String(e)}`);
      repondre(reponse, client ? 400 : 500, {
        erreur: client ? e.message : "Erreur du récepteur (voir le terminal).",
      });
    }
  };
}
