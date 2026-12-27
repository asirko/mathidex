/**
 * Réponses brutes de l'API REST TCGdex v2 (langue `fr`), limitées aux champs utiles.
 * Vérifiées sur l'API réelle le 2026-12-20. C'est cette forme qui est mise en cache
 * (clé = URL) : les fonctions de `tcgdex-mappers.ts` la convertissent ensuite.
 *
 * - `/sets` → `TcgdexApiSetBrief[]`
 * - `/sets/{id}` → `TcgdexApiSet`
 * - `/cards/{id}` → `TcgdexApiCard`
 * - `/series` → `TcgdexApiSerieBrief[]` (vérifiée le 2026-12-23)
 * - `/series/{id}` → `TcgdexApiSerie`
 */

/** Série TCGdex, appelée « bloc » dans l'interface (« Écarlate et Violet »). */
export interface TcgdexApiSerieBrief {
  id: string;
  name: string;
  logo?: string;
}

export interface TcgdexApiSerie extends TcgdexApiSerieBrief {
  /** Extensions du bloc, de la plus ancienne à la plus récente. */
  sets: TcgdexApiSetBrief[];
}

/** URL de base d'une image : ajouter `/high.webp` (carte) ou `.webp` (logo, symbole). */
export type TcgdexAssetBase = string;

export interface TcgdexApiCardCount {
  total: number;
  official: number;
  normal?: number;
  reverse?: number;
  holo?: number;
  firstEd?: number;
}

export interface TcgdexApiSetBrief {
  id: string;
  name: string;
  /** Absent pour environ 40 % des extensions (souvent les anciennes ou les promos). */
  logo?: TcgdexAssetBase;
  symbol?: TcgdexAssetBase;
  cardCount: TcgdexApiCardCount;
}

export interface TcgdexApiCardBrief {
  id: string;
  /** Numéro imprimé sur la carte, avec ses zéros (« 001 ») ou non (« 4 », « TG01 »). */
  localId: string;
  name: string;
  /** Peut manquer quand TCGdex n'a pas encore l'image française. */
  image?: TcgdexAssetBase;
}

export interface TcgdexApiSet extends TcgdexApiSetBrief {
  /** Format `AAAA-MM-JJ`. */
  releaseDate?: string;
  serie?: { id: string; name: string };
  abbreviation?: { official?: string; localized?: string };
  cards: TcgdexApiCardBrief[];
}

export interface TcgdexApiVariants {
  normal?: boolean;
  reverse?: boolean;
  holo?: boolean;
  firstEdition?: boolean;
  wPromo?: boolean;
}

/**
 * Prix Cardmarket en euros. Les champs sans suffixe concernent la carte elle-même ;
 * les champs `-holo` sa version brillante vendue à part sur Cardmarket (la reverse,
 * pour une carte qui existe en normale et en reverse). Toute valeur peut être `null`.
 */
export interface TcgdexApiCardmarketPricing {
  updated: string;
  unit: string;
  idProduct?: number;
  avg?: number | null;
  low?: number | null;
  trend?: number | null;
  avg1?: number | null;
  avg7?: number | null;
  avg30?: number | null;
  'avg-holo'?: number | null;
  'low-holo'?: number | null;
  'trend-holo'?: number | null;
  'avg1-holo'?: number | null;
  'avg7-holo'?: number | null;
  'avg30-holo'?: number | null;
}

/** Prix TCGplayer d'une finition, en dollars. */
export interface TcgdexApiTcgplayerPrice {
  marketPrice?: number | null;
}

/**
 * Prix TCGplayer (marché américain, en dollars). Les anciennes extensions y séparent
 * l'Édition 1 de l'illimitée ; le Set de Base n'a que `holofoil` et `normal`.
 */
export interface TcgdexApiTcgplayerPricing {
  updated?: string;
  unit?: string;
  '1st-edition'?: TcgdexApiTcgplayerPrice | null;
  unlimited?: TcgdexApiTcgplayerPrice | null;
  '1st-edition-holofoil'?: TcgdexApiTcgplayerPrice | null;
  'unlimited-holofoil'?: TcgdexApiTcgplayerPrice | null;
}

export interface TcgdexApiCard extends TcgdexApiCardBrief {
  category?: string;
  rarity?: string;
  illustrator?: string;
  hp?: number;
  types?: string[];
  dexId?: number[];
  set: TcgdexApiSetBrief;
  variants?: TcgdexApiVariants;
  pricing?: {
    cardmarket?: TcgdexApiCardmarketPricing | null;
    tcgplayer?: TcgdexApiTcgplayerPricing | null;
  };
}
