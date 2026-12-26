/// <reference lib="webworker" />

/**
 * Calcul du Trésor hors du fil de l'interface (ADR 0047, E9-02) : la passe unique de
 * `calculerTresor` sur des dizaines de milliers de lignes ne fige jamais l'écran.
 */

import { calculerTresor } from '../calculs/calcul-tresor';
import { depuisColonnes } from './entree-colonnes';
import { DemandeTresor, ReponseTresor } from './tresor.messages';

addEventListener('message', ({ data }: MessageEvent<DemandeTresor>) => {
  let reponse: ReponseTresor;
  try {
    const debut = performance.now();
    const tresor = calculerTresor(depuisColonnes(data.entree));
    reponse = { type: 'resultat', id: data.id, tresor, ms: performance.now() - debut };
  } catch (e) {
    reponse = { type: 'erreur', id: data.id, message: e instanceof Error ? e.message : String(e) };
  }
  postMessage(reponse);
});
