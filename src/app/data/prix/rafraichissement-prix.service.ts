import { Injectable, Injector, effect, inject, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CollectionRepository, EcritureRefusee } from '../cartes/collection-repository';
import { PrixEstimeService } from './prix-estime.service';
import { carteARafraichir, majCarte, passageDu } from './rafraichissement-prix';

/** Clé du dernier passage complet pour une collection, sur cet appareil. */
export function cleDernierPassage(collectionId: string): string {
  // Nouvelle clé depuis E6-09 : l'ancienne (`mathidex.prixRafraichis.<id>`) est ignorée,
  // pour qu'un passage reprenne aussitôt les détails des cartes existantes (ADR 0034).
  return `mathidex.cartesRelues.${collectionId}`;
}

/** Bilan d'un passage, pour les tests et le débogage. */
export type BilanRafraichissement =
  | { statut: 'inutile' }
  | { statut: 'interrompu' }
  | { statut: 'termine'; relues: number; ecrites: number; echecs: number };

/**
 * Rafraîchit les prix estimés de la collection active (E8-03, ADR 0025), côté client
 * puisque Spark n'a pas de Cloud Functions (ADR 0002).
 *
 * À l'ouverture de l'app (et au retour sur l'app, la tablette restant souvent ouverte des
 * jours) : au plus un passage complet par jour et par collection sur cet appareil ; seules
 * les cartes dont l'estimation n'a pas été lue aujourd'hui, ou dont le type et la rareté
 * n'ont pas encore été recopiés (ADR 0034), sont relues. Un lecteur n'écrit rien. Les
 * décisions sont dans `rafraichissement-prix.ts`.
 */
@Injectable({ providedIn: 'root' })
export class RafraichissementPrixService {
  private readonly injector = inject(Injector);
  private readonly collectionActive = inject(CollectionActiveService);
  private readonly repository = inject(CollectionRepository);
  private readonly prix = inject(PrixEstimeService);

  private demarre = false;
  /** Collection en cours de rafraîchissement : un seul passage à la fois. */
  private enCours: string | null = null;

  /** Lance le suivi ; à appeler à l'ouverture de la coquille. Sans effet la deuxième fois. */
  demarrer(): void {
    if (this.demarre) return;
    this.demarre = true;
    effect(
      () => {
        const active = this.collectionActive.active();
        if (active && this.collectionActive.peutModifier()) {
          untracked(() => void this.rafraichir(active.id));
        }
      },
      { injector: this.injector },
    );
    document.addEventListener('visibilitychange', () => {
      const active = this.collectionActive.active();
      if (document.visibilityState === 'visible' && active && this.collectionActive.peutModifier()) {
        void this.rafraichir(active.id);
      }
    });
  }

  /**
   * Rafraîchit les cartes de `collectionId` si aucun passage n'a abouti aujourd'hui.
   * Ne lève jamais. Le passage n'est retenu que s'il a abouti sans échec : sinon il sera
   * repris à la prochaine ouverture, sans relire les cartes déjà faites aujourd'hui.
   */
  async rafraichir(collectionId: string, maintenant = new Date()): Promise<BilanRafraichissement> {
    if (this.enCours === collectionId || !this.modifiable(collectionId)) {
      return { statut: 'inutile' };
    }
    if (!passageDu(this.lireDernierPassage(collectionId), maintenant) || !navigator.onLine) {
      return { statut: 'inutile' };
    }

    this.enCours = collectionId;
    try {
      const cartes = await firstValueFrom(this.repository.ecouter(collectionId));
      const aRelire = cartes.filter((c) => carteARafraichir(c, maintenant));
      // Hors ligne, une écriture Firestore n'aboutit qu'au retour du réseau : on ne
      // l'attend pas pour lire la carte suivante.
      const ecritures: Promise<void>[] = [];
      let echecs = 0;

      for (const carte of aRelire) {
        if (!this.modifiable(collectionId)) return { statut: 'interrompu' };
        let lecture;
        try {
          lecture = await this.prix.lire(carte.tcgdexId, carte.variant, maintenant);
        } catch {
          echecs++;
          continue;
        }
        const maj = majCarte(carte, lecture, maintenant);
        if (!maj) continue;
        if (!this.modifiable(collectionId)) return { statut: 'interrompu' };
        ecritures.push(this.repository.mettreAJourDepuisTcgdex(collectionId, carte.id, maj));
      }

      const resultats = await Promise.allSettled(ecritures);
      const refusees = resultats.filter((r) => r.status === 'rejected');
      if (refusees.some((r) => r.reason instanceof EcritureRefusee)) {
        return { statut: 'interrompu' };
      }
      echecs += refusees.length;
      if (echecs === 0) this.retenirPassage(collectionId, maintenant);
      return { statut: 'termine', relues: aRelire.length, ecrites: ecritures.length, echecs };
    } catch {
      // Lecture des cartes impossible : on réessaiera à la prochaine ouverture.
      return { statut: 'interrompu' };
    } finally {
      this.enCours = null;
    }
  }

  /** Vrai tant que `collectionId` est la collection ouverte et qu'on peut la modifier. */
  private modifiable(collectionId: string): boolean {
    return (
      this.collectionActive.active()?.id === collectionId && this.collectionActive.peutModifier()
    );
  }

  private lireDernierPassage(collectionId: string): Date | null {
    try {
      const brut = localStorage.getItem(cleDernierPassage(collectionId));
      return brut ? new Date(brut) : null;
    } catch {
      return null;
    }
  }

  private retenirPassage(collectionId: string, maintenant: Date): void {
    try {
      localStorage.setItem(cleDernierPassage(collectionId), maintenant.toISOString());
    } catch {
      // Stockage indisponible : les cartes lues aujourd'hui ne seront de toute façon pas relues.
    }
  }
}
