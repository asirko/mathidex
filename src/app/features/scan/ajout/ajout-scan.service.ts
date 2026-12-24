import { Injectable, InjectionToken, inject } from '@angular/core';

import { CollectionCard } from '../../../data/cartes/collection-card.models';
import { CollectionRepository } from '../../../data/cartes/collection-repository';
import { PrixEstimeService } from '../../../data/prix/prix-estime.service';
import { CarteEtVariante } from '../variante/choix-variante';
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

  /**
   * Ajoute la carte si elle n'est pas dans la collection ; sinon ne l'écrit pas et renvoie
   * `doublon`, pour que l'enfant confirme (ADR 0023).
   */
  async ajouter(
    { carte, variant, fiche }: CarteEtVariante,
    maintenant = new Date(),
  ): Promise<EtatAjout> {
    // Sans persistance locale (E6-06), une écriture hors ligne serait perdue à la fermeture.
    if (!this.enLigne()) return { statut: 'erreur', message: PAS_DE_RESEAU };
    try {
      // Le prix dépend de la variante (ADR 0022) ; inconnu, il sera relu plus tard (E8-03),
      // comme les détails (ADR 0034). La fiche déjà chargée évite une lecture de plus.
      const lecture =
        lectureDeLaFiche(fiche, variant, maintenant) ??
        (await this.prix
          .lire(carte.id, variant, maintenant)
          .catch(() => ({ estimation: null, details: null })));
      const resultat = await this.repository.ajouter(
        nouvelleCarte(carte, variant, lecture.estimation, lecture.details),
        maintenant,
      );
      return resultat.statut === 'ajoutee'
        ? { statut: 'fait', quantite: 1 }
        : { statut: 'doublon', carte: resultat.carte };
    } catch (e) {
      return { statut: 'erreur', message: messageErreurAjout(e, this.enLigne()) };
    }
  }

  /** Un exemplaire de plus d'une carte déjà dans la collection, après confirmation. */
  async ajouterUnDePlus(carte: CollectionCard): Promise<EtatAjout> {
    if (!this.enLigne()) return { statut: 'erreur', message: PAS_DE_RESEAU };
    try {
      await this.repository.incrementerQuantite(carte.id, 1);
      return { statut: 'fait', quantite: carte.quantity + 1 };
    } catch (e) {
      return { statut: 'erreur', message: messageErreurAjout(e, this.enLigne()) };
    }
  }
}
