import { Injectable, Injector, effect, inject, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CollectionRepository, EcritureRefusee, MajTcgdex } from '../cartes/collection-repository';
import { PrixEstimeService } from './prix-estime.service';
import { majCarte, memeJour, parVersion, passageDu, versionARelire } from './rafraichissement-prix';

/**
 * Écritures de lignes permises par jour, par collection et par appareil (ADR 0048) :
 * garde-fou contre le quota Spark de 20 000 écritures par jour, jamais atteint en temps
 * normal puisque seuls les prix qui changent sont écrits.
 */
export const PLAFOND_ECRITURES = 5000;

/**
 * Lignes par lot d'écritures (ADR 0048). Chaque lot relance un instantané de toute la
 * collection, mais le SDK Firestore, avec le cache persistant, range dans IndexedDB l'objet
 * du lot entier une fois par écriture : un lot de k lignes coûte k². Mesuré sur 5 000
 * lignes (processeur ×4) : 500 lignes figent l'appli 60 s d'un bloc ; 50 est le compromis.
 */
export const TAILLE_LOT = 50;

/** Clé des écritures du jour pour une collection, sur cet appareil. */
export function cleEcrituresDuJour(collectionId: string): string {
  return `mathidex.prixEcrits.${collectionId}`;
}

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
  | { statut: 'termine'; relues: number; ecrites: number; echecs: number }
  /** Plafond du jour atteint : le passage n'est pas retenu et reprendra demain. */
  | { statut: 'plafond'; ecrites: number; echecs: number };

/**
 * Rafraîchit les prix estimés de la collection active (E8-03, ADR 0025), côté client
 * puisque Spark n'a pas de Cloud Functions (ADR 0002).
 *
 * À l'ouverture de l'app (et au retour sur l'app, la tablette restant souvent ouverte des
 * jours) : au plus un passage complet par jour et par collection, tous appareils
 * confondus (`prixRelusLe` de la collection, ADR 0048). Seules les lignes dont le prix
 * change vraiment sont écrites, au plus `PLAFOND_ECRITURES` par jour ; les versions à
 * moins de 1 € ne sont relues qu'un jour sur sept. La fiche TCGdex d'une version n'est lue
 * qu'une fois, et les écritures partent par lots de `TAILLE_LOT` : un instantané local par
 * lot et non par ligne. Un lecteur n'écrit rien. Les décisions sont dans
 * `rafraichissement-prix.ts`.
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
      if (
        document.visibilityState === 'visible' &&
        active &&
        this.collectionActive.peutModifier()
      ) {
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
      // Passage déjà fait aujourd'hui sur un autre appareil : rien à relire.
      const relusLe = await this.repository.prixRelusLe(collectionId).catch(() => null);
      if (!passageDu(relusLe, maintenant)) {
        this.retenirPassage(collectionId, maintenant);
        return { statut: 'inutile' };
      }
      const budget = PLAFOND_ECRITURES - this.lireEcrituresDuJour(collectionId, maintenant);
      if (budget <= 0) return { statut: 'plafond', ecrites: 0, echecs: 0 };
      const cartes = await firstValueFrom(this.repository.ecouter(collectionId));
      const versions = parVersion(cartes).filter((v) => versionARelire(v, maintenant));
      // Hors ligne, un lot n'aboutit qu'au retour du réseau : on ne l'attend pas pour lire
      // la version suivante.
      const lots: { taille: number; ecriture: Promise<void> }[] = [];
      let lot: MajTcgdex[] = [];
      let echecs = 0;
      let prevues = 0;
      let plafond = false;
      const envoyer = (): boolean => {
        if (lot.length === 0) return true;
        if (!this.modifiable(collectionId)) return false;
        lots.push({
          taille: lot.length,
          ecriture: this.repository.mettreAJourDepuisTcgdex(collectionId, lot),
        });
        lot = [];
        return true;
      };

      parcours: for (const lignes of versions) {
        if (!this.modifiable(collectionId)) return { statut: 'interrompu' };
        const [{ tcgdexId, variant }] = lignes;
        let lecture;
        try {
          lecture = await this.prix.lire(tcgdexId, variant, maintenant);
        } catch {
          echecs += lignes.length;
          continue;
        }
        for (const carte of lignes) {
          const champs = majCarte(carte, lecture);
          if (!champs) continue;
          if (prevues === budget) {
            plafond = true;
            break parcours;
          }
          prevues++;
          lot.push({ carteId: carte.id, champs });
          if (lot.length === TAILLE_LOT && !envoyer()) return { statut: 'interrompu' };
        }
      }
      if (!envoyer()) return { statut: 'interrompu' };
      this.ajouterEcrituresDuJour(collectionId, maintenant, prevues);

      const resultats = await Promise.allSettled(lots.map((l) => l.ecriture));
      let ecrites = 0;
      for (const [i, r] of resultats.entries()) {
        if (r.status === 'fulfilled') {
          ecrites += lots[i].taille;
        } else if (r.reason instanceof EcritureRefusee) {
          return { statut: 'interrompu' };
        } else {
          echecs += lots[i].taille;
        }
      }
      if (plafond) return { statut: 'plafond', ecrites, echecs };
      if (echecs === 0) {
        try {
          await this.repository.noterPrixRelus(collectionId, maintenant);
        } catch (e) {
          if (e instanceof EcritureRefusee) return { statut: 'interrompu' };
          echecs++;
        }
      }
      if (echecs === 0) this.retenirPassage(collectionId, maintenant);
      const relues = versions.reduce((n, v) => n + v.length, 0);
      return { statut: 'termine', relues, ecrites, echecs };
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

  /** Lignes déjà écrites aujourd'hui pour cette collection sur cet appareil. */
  private lireEcrituresDuJour(collectionId: string, maintenant: Date): number {
    try {
      const { jour, n } =
        JSON.parse(localStorage.getItem(cleEcrituresDuJour(collectionId)) ?? 'null') ?? {};
      return typeof jour === 'string' &&
        typeof n === 'number' &&
        memeJour(new Date(jour), maintenant)
        ? n
        : 0;
    } catch {
      return 0;
    }
  }

  private ajouterEcrituresDuJour(collectionId: string, maintenant: Date, n: number): void {
    if (n === 0) return;
    try {
      const total = this.lireEcrituresDuJour(collectionId, maintenant) + n;
      localStorage.setItem(
        cleEcrituresDuJour(collectionId),
        JSON.stringify({ jour: maintenant.toISOString(), n: total }),
      );
    } catch {
      // Stockage indisponible : le plafond ne vaut que pour ce passage.
    }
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
