import { Injectable, Injector, effect, inject, untracked } from '@angular/core';

import { CollectionActiveService } from '../../core/collection-active.service';
import { passageDu } from '../prix/rafraichissement-prix';
import { CollectionRepository } from './collection-repository';
import {
  PLAFOND_ECRITURES,
  ajouterEcrituresDuJour,
  lireEcrituresDuJour,
} from './ecritures-du-jour';

/** Délai après lequel une ligne supprimée est effacée pour de bon (ADR 0049, A.2). */
export const DELAI_PURGE_JOURS = 30;

/** Lignes effacées par lot : la même taille que les lots du passage des prix (ADR 0048). */
export const TAILLE_LOT_PURGE = 50;

/** Clé de la dernière purge complète pour une collection, sur cet appareil. */
export function cleDernierePurge(collectionId: string): string {
  return `mathidex.lignesPurgees.${collectionId}`;
}

/** Bilan d'une purge, pour les tests et le débogage. */
export type BilanPurge =
  | { statut: 'inutile' }
  | { statut: 'interrompu'; effacees: number }
  | { statut: 'plafond'; effacees: number }
  | { statut: 'termine'; effacees: number };

/**
 * Efface pour de bon les lignes supprimées depuis plus de `DELAI_PURGE_JOURS` jours dans la
 * collection ouverte (ADR 0049, A.2). Seul le propriétaire le fait, au plus une fois par
 * jour et par appareil, en tâche de fond, par lots de `TAILLE_LOT_PURGE`, sous le plafond
 * d'écritures du jour partagé avec le passage des prix (ADR 0048).
 */
@Injectable({ providedIn: 'root' })
export class PurgeSuppressionsService {
  private readonly injector = inject(Injector);
  private readonly collectionActive = inject(CollectionActiveService);
  private readonly repository = inject(CollectionRepository);

  private demarre = false;
  private enCours: string | null = null;

  /** Lance la purge à l'ouverture d'une collection ; sans effet la deuxième fois. */
  demarrer(): void {
    if (this.demarre) return;
    this.demarre = true;
    effect(
      () => {
        const active = this.collectionActive.active();
        if (active && this.collectionActive.estProprietaire()) {
          untracked(() => void this.purger(active.id));
        }
      },
      { injector: this.injector },
    );
  }

  /** Efface les lignes à purger de `collectionId`. Ne lève jamais. */
  async purger(collectionId: string, maintenant = new Date()): Promise<BilanPurge> {
    if (this.enCours === collectionId || !this.proprietaire(collectionId)) {
      return { statut: 'inutile' };
    }
    if (!passageDu(this.lireDernierePurge(collectionId), maintenant) || !navigator.onLine) {
      return { statut: 'inutile' };
    }
    this.enCours = collectionId;
    let effacees = 0;
    try {
      const avant = new Date(maintenant.getTime() - DELAI_PURGE_JOURS * 24 * 3600 * 1000);
      const ids = await this.repository.supprimeesAvant(collectionId, avant);
      for (let debut = 0; debut < ids.length; debut += TAILLE_LOT_PURGE) {
        if (!this.proprietaire(collectionId)) return { statut: 'interrompu', effacees };
        const budget = PLAFOND_ECRITURES - lireEcrituresDuJour(collectionId, maintenant);
        if (budget <= 0) return { statut: 'plafond', effacees };
        const lot = ids.slice(debut, debut + Math.min(TAILLE_LOT_PURGE, budget));
        await this.repository.effacer(collectionId, lot);
        ajouterEcrituresDuJour(collectionId, maintenant, lot.length);
        effacees += lot.length;
        if (lot.length < TAILLE_LOT_PURGE && debut + lot.length < ids.length) {
          return { statut: 'plafond', effacees };
        }
      }
      this.retenirPurge(collectionId, maintenant);
      return { statut: 'termine', effacees };
    } catch {
      // Lecture ou lot refusé : on réessaiera à la prochaine ouverture.
      return { statut: 'interrompu', effacees };
    } finally {
      this.enCours = null;
    }
  }

  private proprietaire(collectionId: string): boolean {
    return (
      this.collectionActive.active()?.id === collectionId && this.collectionActive.estProprietaire()
    );
  }

  private lireDernierePurge(collectionId: string): Date | null {
    try {
      const brut = localStorage.getItem(cleDernierePurge(collectionId));
      return brut ? new Date(brut) : null;
    } catch {
      return null;
    }
  }

  private retenirPurge(collectionId: string, maintenant: Date): void {
    try {
      localStorage.setItem(cleDernierePurge(collectionId), maintenant.toISOString());
    } catch {
      // Stockage indisponible : la purge sera seulement retentée à la prochaine ouverture.
    }
  }
}
