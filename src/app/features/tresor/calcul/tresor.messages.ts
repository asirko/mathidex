import { Tresor } from '../calculs/calcul-tresor';
import { EntreeColonnes } from './entree-colonnes';

/** Messages échangés avec `tresor.worker.ts` (ADR 0047, E9-02). */

/** Un calcul à faire ; `id` relie la réponse à sa demande. */
export interface DemandeTresor {
  id: number;
  /** En colonnes : ses tableaux sont transférés sans copie. */
  entree: EntreeColonnes;
}

export type ReponseTresor =
  | {
      type: 'resultat';
      id: number;
      tresor: Tresor;
      /** Durée du travail du worker (ms) : reconstitution des lignes et calcul. */
      ms: number;
    }
  | { type: 'erreur'; id: number; message: string };
