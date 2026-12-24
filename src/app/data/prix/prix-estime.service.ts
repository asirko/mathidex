import { Injectable, inject } from '@angular/core';

import {
  DetailsCarte,
  EstimatedPrice,
  Variant,
  detailsDeLaFiche,
} from '../cartes/collection-card.models';
import { TcgdexService } from '../tcgdex/tcgdex.service';
import { prixEstime } from './prix-estime';

/** Ce qu'une lecture de la fiche TCGdex apporte à une carte de la collection. */
export interface LectureTcgdex {
  /** Prix Cardmarket de la variante (ADR 0022), `null` sans prix. */
  estimation: EstimatedPrice | null;
  /** Type, rareté, catégorie (ADR 0034), `null` si la carte est inconnue de TCGdex. */
  details: DetailsCarte | null;
}

/** Va chercher le prix Cardmarket d'une carte via TCGdex (ADR 0022). */
@Injectable({ providedIn: 'root' })
export class PrixEstimeService {
  private readonly tcgdex = inject(TcgdexService);

  /**
   * Prix estimé de la carte `tcgdexId` dans la variante donnée ; `null` si la carte est
   * inconnue de TCGdex ou si Cardmarket n'a pas de prix pour cette variante. Une erreur
   * réseau sans réponse en cache est propagée : ce n'est pas une absence de prix.
   */
  async estimer(
    tcgdexId: string,
    variant: Variant,
    maintenant: Date = new Date(),
  ): Promise<EstimatedPrice | null> {
    return (await this.lire(tcgdexId, variant, maintenant)).estimation;
  }

  /** Prix et détails de la carte, en une seule lecture de sa fiche. Erreurs : voir `estimer`. */
  async lire(
    tcgdexId: string,
    variant: Variant,
    maintenant: Date = new Date(),
  ): Promise<LectureTcgdex> {
    const fiche = await this.tcgdex.getCard(tcgdexId);
    return {
      estimation: prixEstime(fiche?.cardmarket, variant, maintenant),
      details: fiche ? detailsDeLaFiche(fiche) : null,
    };
  }
}
