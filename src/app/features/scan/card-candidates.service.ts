import { Injectable, inject } from '@angular/core';

import { TcgdexService } from '../../data/tcgdex/tcgdex.service';
import { CardIndex, buildCardIndex } from './matching/card-index';
import { CandidateQuery, CardCandidate, rankCandidates } from './matching/candidate-ranking';

/** Série TCGdex de TCG Pocket (jeu mobile) : aucune carte physique à proposer. */
const POCKET_SERIE = 'tcgp';
/** Séries de l'époque Wizards of the Coast (1999-2003). */
const WIZARDS_SERIES = ['base', 'neo', 'ecard'];

/**
 * Cartes TCGdex candidates pour une lecture OCR (E5-04 à E5-06, ADR 0018). L'index des
 * cartes est construit une fois par session à partir du cache IndexedDB.
 */
@Injectable({ providedIn: 'root' })
export class CardCandidatesService {
  private readonly tcgdex = inject(TcgdexService);
  private index: Promise<CardIndex> | null = null;

  /** Charge l'index à l'avance (par exemple à l'ouverture du scan). */
  loadIndex(): Promise<CardIndex> {
    this.index ??= this.buildIndex().catch((error: unknown) => {
      this.index = null;
      throw error;
    });
    return this.index;
  }

  /** Au plus 3 cartes, la plus probable en tête ; vide si rien ne correspond. */
  async find(query: CandidateQuery): Promise<CardCandidate[]> {
    const [index, codeSets] = await Promise.all([
      this.loadIndex(),
      // Un code mal lu ou TCGdex injoignable pour ce filtre : on cherche sans le code.
      query.setCode ? this.tcgdex.findSetsByCode(query.setCode).catch(() => []) : [],
    ]);
    return rankCandidates(
      index,
      query,
      codeSets.map((set) => set.id),
    );
  }

  private async buildIndex(): Promise<CardIndex> {
    const [cards, sets, pocket, ...wizards] = await Promise.all([
      this.tcgdex.getCardIndex(),
      this.tcgdex.getSets(),
      this.tcgdex.getSerieSets(POCKET_SERIE),
      ...WIZARDS_SERIES.map((serie) => this.tcgdex.getSerieSets(serie)),
    ]);
    return buildCardIndex(cards, sets, {
      excluded: pocket.map((set) => set.id),
      wizardsEra: wizards.flat().map((set) => set.id),
    });
  }
}
