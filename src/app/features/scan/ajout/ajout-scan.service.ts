import { Injectable, InjectionToken, inject } from '@angular/core';

import { CollectionRepository } from '../../../data/cartes/collection-repository';
import { PrixEstimeService } from '../../../data/prix/prix-estime.service';
import { CarteEtExemplaires } from '../variante/choix-variante';
import {
  EtatAjout,
  PAS_DE_RESEAU,
  lectureDeLaFiche,
  messageErreurAjout,
  nouvelleCarte,
} from './ajout-scan';

/** Le navigateur se croit-il en ligne ? Remplaçable dans les tests. */
export const EN_LIGNE = new InjectionToken<() => boolean>('EN_LIGNE', {
  providedIn: 'root',
  factory: () => () => typeof navigator === 'undefined' || navigator.onLine,
});

/**
 * Ajout à la collection active de la carte choisie au scan (E7-05). Ne lève jamais :
 * renvoie l'état à afficher.
 */
@Injectable({ providedIn: 'root' })
export class AjoutScanService {
  private readonly repository = inject(CollectionRepository);
  private readonly prix = inject(PrixEstimeService);
  private readonly enLigne = inject(EN_LIGNE);

  /** Ajoute tous les exemplaires, en une seule écriture : tout est ajouté, ou rien. */
  async ajouter(
    { carte, exemplaires, fiche }: CarteEtExemplaires,
    maintenant = new Date(),
  ): Promise<EtatAjout> {
    // Sans persistance locale (E6-06), une écriture hors ligne serait perdue à la fermeture.
    if (!this.enLigne()) return { statut: 'erreur', message: PAS_DE_RESEAU };
    try {
      const nouvelles = await Promise.all(
        exemplaires.map(async (e) => {
          // Le prix dépend de la version (ADR 0022) ; inconnu, il sera relu plus tard (E8-03),
          // comme les détails (ADR 0034). La fiche déjà chargée évite une lecture de plus.
          const lecture =
            lectureDeLaFiche(fiche, e.variant, maintenant) ??
            (await this.prix
              .lire(carte.id, e.variant, maintenant)
              .catch(() => ({ estimation: null, details: null })));
          return nouvelleCarte(carte, e, lecture.estimation, lecture.details);
        }),
      );
      await this.repository.ajouterExemplaires(nouvelles, maintenant);
      return { statut: 'fait' };
    } catch (e) {
      return { statut: 'erreur', message: messageErreurAjout(e, this.enLigne()) };
    }
  }
}
