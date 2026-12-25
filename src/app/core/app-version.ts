import { VERSION_FRONT } from './nouveautes/journal';

/**
 * Version de l'application : dernier commit qui change le front, tirée de git au build par
 * `scripts/nouveautes.mjs` (ADR 0037). « dev » sans historique git.
 */
export const appVersion: string = VERSION_FRONT.libelle;
