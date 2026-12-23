// Fonctions pures du script `npm run firestore` (ADR 0027) : arguments, chemins, clés,
// conversion des valeurs Firestore en JSON lisible et inversement.
import { homedir } from 'node:os';
import { join } from 'node:path';

export const PROJET = 'mathidex-5c8e4';
export const LIMITE_PAR_DEFAUT = 50;

/** Commandes, et la clé qu'elles utilisent. */
export const COMMANDES = { lire: 'lecture', ecrire: 'ecriture', supprimer: 'ecriture' };

export const AIDE = `Usage : npm run firestore -- <commande> <chemin> [options]

  lire <document>                        un document
  lire <collection> [--limite N] [--ou champ==valeur]
                                         les documents d'une collection
  ecrire <document> '<json>' [--remplacer]
                                         fusionne (ou remplace) le document
  supprimer <document>                   supprime le document

Valeurs spéciales en écriture : {"$date": "2026-12-24T10:00:00Z"}, "$maintenant"
(heure du serveur), "$supprimer" (retire le champ, en fusion seulement).
Clés : ~/.mathidex/claude-lecture.json et claude-ecriture.json, ou les variables
MATHIDEX_CLE_LECTURE et MATHIDEX_CLE_ECRITURE (ADR 0027).`;

/** Erreur d'usage : message affiché sans pile. */
export class ErreurUsage extends Error {}

/** Segments d'un chemin Firestore (`a/b/c`), sans segment vide ni `.`/`..`. */
export function segments(chemin) {
  const morceaux = String(chemin ?? '')
    .split('/')
    .filter((s) => s !== '');
  if (morceaux.length === 0) throw new ErreurUsage('Chemin manquant.');
  for (const s of morceaux) {
    if (s === '.' || s === '..') throw new ErreurUsage(`Segment interdit : « ${s} ».`);
  }
  return morceaux;
}

/** `document` si le chemin a un nombre pair de segments, sinon `collection`. */
export function typeChemin(chemin) {
  return segments(chemin).length % 2 === 0 ? 'document' : 'collection';
}

/** Analyse la ligne de commande (après `--`). */
export function analyserArguments(argv) {
  const positionnels = [];
  const options = { limite: LIMITE_PAR_DEFAUT, ou: null, remplacer: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--limite') {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n < 1 || n > 1000) {
        throw new ErreurUsage('--limite attend un entier entre 1 et 1000.');
      }
      options.limite = n;
    } else if (a === '--ou') {
      options.ou = analyserFiltre(argv[++i]);
    } else if (a === '--remplacer') {
      options.remplacer = true;
    } else if (a === '--aide' || a === '-h' || a === '--help') {
      return { commande: 'aide' };
    } else if (a.startsWith('--')) {
      throw new ErreurUsage(`Option inconnue : ${a}`);
    } else {
      positionnels.push(a);
    }
  }
  const [commande, chemin, json] = positionnels;
  if (!commande) return { commande: 'aide' };
  if (!(commande in COMMANDES)) throw new ErreurUsage(`Commande inconnue : ${commande}`);
  const type = typeChemin(chemin);
  if (commande !== 'lire' && type !== 'document') {
    throw new ErreurUsage(`« ${commande} » attend un chemin de document (nombre pair de segments).`);
  }
  if (commande === 'lire' && type === 'document' && options.ou) {
    throw new ErreurUsage('--ou ne s’applique qu’à une collection.');
  }
  let donnees;
  if (commande === 'ecrire') {
    if (json === undefined) throw new ErreurUsage('« ecrire » attend les données en JSON.');
    try {
      donnees = JSON.parse(json);
    } catch {
      throw new ErreurUsage('Données JSON invalides.');
    }
    if (typeof donnees !== 'object' || donnees === null || Array.isArray(donnees)) {
      throw new ErreurUsage('Les données doivent être un objet JSON.');
    }
  } else if (json !== undefined) {
    throw new ErreurUsage(`Argument en trop : ${json}`);
  }
  return { commande, chemin: segments(chemin).join('/'), type, donnees, ...options };
}

/** `champ==valeur` ; la valeur est lue en JSON si possible (`null`, nombres…), sinon texte. */
export function analyserFiltre(texte) {
  const i = String(texte ?? '').indexOf('==');
  if (i <= 0) throw new ErreurUsage('--ou attend champ==valeur.');
  const champ = texte.slice(0, i);
  const brut = texte.slice(i + 2);
  let valeur;
  try {
    valeur = JSON.parse(brut);
  } catch {
    valeur = brut;
  }
  return { champ, valeur };
}

/** Fichier de clé à utiliser pour `usage` (`lecture` ou `ecriture`). */
export function cheminCle(usage, env = process.env, maison = homedir()) {
  const variable = usage === 'lecture' ? 'MATHIDEX_CLE_LECTURE' : 'MATHIDEX_CLE_ECRITURE';
  return env[variable]?.trim() || join(maison, '.mathidex', `claude-${usage}.json`);
}

/** Vérifie qu'une clé de compte de service vise bien ce projet. */
export function verifierCle(cle, usage) {
  if (cle?.type !== 'service_account' || typeof cle.client_email !== 'string') {
    throw new ErreurUsage(`La clé de ${usage} n'est pas une clé de compte de service.`);
  }
  if (cle.project_id !== PROJET) {
    throw new ErreurUsage(`La clé de ${usage} vise le projet « ${cle.project_id} », pas ${PROJET}.`);
  }
  return cle;
}

/**
 * Valeur Firestore → JSON lisible. `estDate(v)` reconnaît un Timestamp ; les dates
 * deviennent `{"$date": iso}`, les références `{"$ref": chemin}`.
 */
export function versJson(valeur, estDate, estReference = () => false) {
  if (valeur === null || typeof valeur !== 'object') return valeur;
  if (estDate(valeur)) return { $date: valeur.toDate().toISOString() };
  if (estReference(valeur)) return { $ref: valeur.path };
  if (Array.isArray(valeur)) return valeur.map((v) => versJson(v, estDate, estReference));
  return Object.fromEntries(
    Object.entries(valeur).map(([k, v]) => [k, versJson(v, estDate, estReference)]),
  );
}

/**
 * JSON → valeurs à écrire. `fabriques` fournit `date(Date)`, `maintenant()` et
 * `supprimer()` (Timestamp, FieldValue.serverTimestamp, FieldValue.delete).
 */
export function depuisJson(valeur, fabriques, racine = true) {
  if (valeur === '$maintenant') return fabriques.maintenant();
  if (valeur === '$supprimer') {
    if (racine) throw new ErreurUsage('"$supprimer" ne s’utilise que pour un champ.');
    return fabriques.supprimer();
  }
  if (valeur === null || typeof valeur !== 'object') return valeur;
  if (Array.isArray(valeur)) return valeur.map((v) => depuisJson(v, fabriques, false));
  const cles = Object.keys(valeur);
  if (cles.length === 1 && cles[0] === '$date') {
    const date = new Date(valeur.$date);
    if (Number.isNaN(date.getTime())) throw new ErreurUsage(`Date invalide : ${valeur.$date}`);
    return fabriques.date(date);
  }
  return Object.fromEntries(
    Object.entries(valeur).map(([k, v]) => [k, depuisJson(v, fabriques, false)]),
  );
}
