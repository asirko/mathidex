import { Injectable, inject } from '@angular/core';

import { EstimatedPrice, Variant } from '../cartes/collection-card.models';
import { TcgdexService } from '../tcgdex/tcgdex.service';
import { prixEstime } from './prix-estime';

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
    const carte = await this.tcgdex.getCard(tcgdexId);
    return prixEstime(carte?.cardmarket, variant, maintenant);
  }
}
