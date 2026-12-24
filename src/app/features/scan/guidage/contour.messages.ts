import { Corners } from '../image/card-geometry';

/** Messages échangés avec `contour.worker.ts` (guidage en direct, ADR 0031). */

/** Image réduite du flux à analyser ; le bitmap est transféré au worker. */
export interface DemandeAnalyse {
  image: ImageBitmap;
}

export type ReponseWorker =
  | {
      type: 'mesure';
      coins: Corners | null;
      largeur: number;
      hauteur: number;
      nettete: number;
      /** Durée de l'analyse dans le worker (ms). */
      ms: number;
    }
  | { type: 'erreur'; message: string };
