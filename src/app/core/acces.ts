/**
 * Vérification de l'accès après connexion (E4-03). Les clients ne lisent pas
 * `allowedUsers` (ADR 0003) : un compte hors liste blanche, ou à l'e-mail non vérifié, se
 * repère au refus de sa première lecture Firestore, la requête « mes collections ».
 */

/** Issue de la lecture de contrôle. */
export type ResultatVerification = 'autorise' | 'refuse' | 'reseau' | 'erreur';

/** D'où vient l'utilisateur vérifié : popup Google, ou session restaurée au démarrage. */
export type OrigineVerification = 'connexion' | 'session';

/**
 * État de l'accès de l'utilisateur Firebase courant.
 * - `aucun` : personne de connecté ;
 * - `verification` : lecture de contrôle en cours ;
 * - `autorise` : l'app s'ouvre ;
 * - `refuse` : hors liste blanche, la session est fermée ;
 * - `echec` : contrôle impossible juste après la connexion (réseau…), la session reste
 *   ouverte et un nouvel appui relance le contrôle.
 */
export type EtatAcces = 'aucun' | 'verification' | 'autorise' | 'refuse' | 'echec';

/** Codes Firestore d'un refus des règles. */
const CODES_REFUS = new Set(['permission-denied', 'unauthenticated']);

/** Codes Firestore d'un serveur injoignable (hors ligne, délai dépassé). */
const CODES_RESEAU = new Set(['unavailable', 'deadline-exceeded']);

/** Code d'une erreur Firebase, sans le préfixe éventuel (`firestore/permission-denied`). */
function codeErreur(erreur: unknown): string | null {
  const code = (erreur as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code.replace(/^firestore\//, '') : null;
}

/** Classe l'échec de la lecture de contrôle : refus des règles, réseau, ou autre. */
export function classerErreurVerification(
  erreur: unknown,
): Exclude<ResultatVerification, 'autorise'> {
  const code = codeErreur(erreur);
  if (code !== null && CODES_REFUS.has(code)) return 'refuse';
  if (code !== null && CODES_RESEAU.has(code)) return 'reseau';
  return 'erreur';
}

/**
 * État après la lecture de contrôle. Un refus ferme toujours la session. Si le contrôle
 * n'aboutit pas, on laisse entrer une session restaurée (usage hors ligne, les règles
 * protègent les données), mais pas une connexion qui vient d'avoir lieu : le message
 * d'erreur s'affiche sur la page de connexion.
 */
export function etatApresVerification(
  resultat: ResultatVerification,
  origine: OrigineVerification,
): Extract<EtatAcces, 'autorise' | 'refuse' | 'echec'> {
  switch (resultat) {
    case 'autorise':
      return 'autorise';
    case 'refuse':
      return 'refuse';
    default:
      return origine === 'session' ? 'autorise' : 'echec';
  }
}
