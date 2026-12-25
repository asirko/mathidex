import { Injectable, signal } from '@angular/core';

import { JOURNAL, VERSION_FRONT } from './journal';
import { annonceAOuverture, type EntreeJournal, type VersionFront } from './nouveautes';

/** Date de la dernière version vue sur cet appareil (ADR 0037). */
export const CLE_VU_LE = 'mathidex-nouveautes-vu-le';

/** Version et journal embarqués, remplaçables dans les tests. */
export interface SourceNouveautes {
  readonly version: VersionFront;
  readonly journal: readonly EntreeJournal[];
}

/**
 * Nouveautés à montrer à l'ouverture : celles parues depuis la dernière version vue sur cet
 * appareil. La version n'est retenue qu'une fois la modale fermée, pour qu'un rechargement
 * entre-temps ne fasse pas perdre l'annonce.
 */
@Injectable({ providedIn: 'root' })
export class NouveautesService {
  /** Textes à montrer ; vide quand il n'y a rien à annoncer. */
  readonly textes = signal<readonly string[]>([]);
  private vuLe: string | null = null;

  start(source: SourceNouveautes = { version: VERSION_FRONT, journal: JOURNAL }): void {
    const annonce = annonceAOuverture(this.lire(), source.version, source.journal);
    this.vuLe = annonce.vuLe;
    if (annonce.textes.length > 0) this.textes.set(annonce.textes);
    else this.retenir();
  }

  /** L'utilisateur a lu les nouveautés. */
  lu(): void {
    this.textes.set([]);
    this.retenir();
  }

  private retenir(): void {
    if (!this.vuLe) return;
    try {
      localStorage.setItem(CLE_VU_LE, this.vuLe);
    } catch {
      // Stockage indisponible (navigation privée) : l'annonce reviendra, sans gravité.
    }
    this.vuLe = null;
  }

  private lire(): string | null {
    try {
      return localStorage.getItem(CLE_VU_LE);
    } catch {
      return null;
    }
  }
}
