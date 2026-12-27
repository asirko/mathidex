/** Données TCGdex telles que l'application les utilise (voir `tcgdex-mappers.ts`). */

/** Série TCGdex, appelée « bloc » dans l'interface (« Écarlate et Violet »). */
export interface TcgdexSerieSummary {
  id: string;
  name: string;
}

export interface TcgdexSerie extends TcgdexSerieSummary {
  /** De la plus ancienne à la plus récente. */
  sets: TcgdexSetSummary[];
}

/** Pour les images de carte et les logos, utiliser `tcgdex-assets.ts`. */
export interface TcgdexSetSummary {
  id: string;
  name: string;
  logo?: string;
  symbol?: string;
  /** `official` : numéro imprimé après la barre (« 001/198 ») ; `total` inclut les secrètes. */
  cardCount: { total: number; official: number };
}

export interface TcgdexCardSummary {
  id: string;
  localId: string;
  name: string;
  image?: string;
}

export interface TcgdexSet extends TcgdexSetSummary {
  releaseDate?: string;
  serie?: { id: string; name: string };
  abbreviation?: { official?: string; localized?: string };
  cards: TcgdexCardSummary[];
}

export interface TcgdexVariants {
  normal: boolean;
  reverse: boolean;
  holo: boolean;
  firstEdition: boolean;
}

/** Statistiques Cardmarket en euros ; `null` quand Cardmarket n'a pas la donnée. */
export interface CardmarketPriceStats {
  avg: number | null;
  low: number | null;
  trend: number | null;
  avg1: number | null;
  avg7: number | null;
  avg30: number | null;
}

export interface CardmarketPrices {
  /** Date ISO de la mise à jour par TCGdex. */
  updated: string;
  idProduct?: number;
  /** La carte elle-même (normale, ou holo pour une carte holo). */
  normal: CardmarketPriceStats;
  /** Sa version brillante vendue à part (la reverse d'une carte normale). */
  holo: CardmarketPriceStats;
}

export interface TcgdexCard extends TcgdexCardSummary {
  category?: string;
  rarity?: string;
  illustrator?: string;
  hp?: number;
  types: string[];
  dexIds: number[];
  set: TcgdexSetSummary;
  variants?: TcgdexVariants;
  cardmarket?: CardmarketPrices;
  /** Prix de l'Édition 1 ÷ prix de l'illimitée chez TCGplayer (ADR 0053). */
  ratioEdition1?: number;
}
