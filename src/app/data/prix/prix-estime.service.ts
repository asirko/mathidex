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
  /** Image de la carte, française sinon anglaise (ADR 0054) ; absente si aucune n'est connue. */
  image?: string;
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

  /** Prix, détails et image de la carte, d'après sa fiche. Erreurs : voir `estimer`. */
  async lire(
    tcgdexId: string,
    variant: Variant,
    maintenant: Date = new Date(),
  ): Promise<LectureTcgdex> {
    const fiche = await this.tcgdex.getCard(tcgdexId);
    // L'image est un plus : son échec ne fait pas perdre le prix.
    const image =
      fiche && (fiche.image ?? (await this.tcgdex.imageAnglaise(tcgdexId).catch(() => undefined)));
    return {
      estimation: prixEstime(fiche, variant, maintenant),
      details: fiche ? detailsDeLaFiche(fiche) : null,
      ...(image && { image }),
    };
  }
}
