import {
  TcgdexApiCard,
  TcgdexApiCardBrief,
  TcgdexApiCardmarketPricing,
  TcgdexApiSerie,
  TcgdexApiSerieBrief,
  TcgdexApiSet,
  TcgdexApiSetBrief,
  TcgdexApiTcgplayerPrice,
  TcgdexApiTcgplayerPricing,
  TcgdexApiVariants,
} from './tcgdex-api.types';
import {
  CardmarketPrices,
  TcgdexCard,
  TcgdexCardSummary,
  TcgdexSerie,
  TcgdexSerieSummary,
  TcgdexSet,
  TcgdexSetSummary,
  TcgdexVariants,
} from './tcgdex.models';

/** Conversion des réponses brutes TCGdex (voir `tcgdex-api.types.ts`). Fonctions pures. */

export function toSerieSummary(raw: TcgdexApiSerieBrief): TcgdexSerieSummary {
  return { id: raw.id, name: raw.name };
}

export function toSerie(raw: TcgdexApiSerie): TcgdexSerie {
  return { ...toSerieSummary(raw), sets: (raw.sets ?? []).map(toSetSummary) };
}

export function toSetSummary(raw: TcgdexApiSetBrief): TcgdexSetSummary {
  return {
    id: raw.id,
    name: raw.name,
    ...optional('logo', nonEmpty(raw.logo)),
    ...optional('symbol', nonEmpty(raw.symbol)),
    cardCount: {
      total: count(raw.cardCount?.total),
      official: count(raw.cardCount?.official),
    },
  };
}

export function toCardSummary(raw: TcgdexApiCardBrief): TcgdexCardSummary {
  return {
    id: raw.id,
    localId: raw.localId,
    name: raw.name,
    ...optional('image', nonEmpty(raw.image)),
  };
}

/**
 * Images anglaises des cartes qui n'en ont pas en français, par id de carte (ADR 0054) : une
 * carte a le même id dans toutes les langues.
 */
export function imagesDeSecours(
  francaises: readonly TcgdexApiCardBrief[],
  anglaises: readonly TcgdexApiCardBrief[],
): Record<string, string> {
  const sansImage = new Set(francaises.filter((c) => !nonEmpty(c.image)).map((c) => c.id));
  const images: Record<string, string> = {};
  for (const { id, image } of anglaises) {
    const url = nonEmpty(image);
    if (url && sansImage.has(id)) images[id] = url;
  }
  return images;
}

export function toSet(raw: TcgdexApiSet): TcgdexSet {
  return {
    ...toSetSummary(raw),
    ...optional('releaseDate', nonEmpty(raw.releaseDate)),
    ...optional('serie', raw.serie),
    ...optional('abbreviation', raw.abbreviation),
    cards: (raw.cards ?? []).map(toCardSummary),
  };
}

export function toCard(raw: TcgdexApiCard): TcgdexCard {
  return {
    ...toCardSummary(raw),
    ...optional('category', nonEmpty(raw.category)),
    ...optional('rarity', nonEmpty(raw.rarity)),
    ...optional('illustrator', nonEmpty(raw.illustrator)),
    ...optional('hp', finite(raw.hp) ?? undefined),
    types: raw.types ?? [],
    dexIds: raw.dexId ?? [],
    set: toSetSummary(raw.set),
    ...optional('variants', raw.variants ? toVariants(raw.variants) : undefined),
    ...optional('cardmarket', toCardmarketPrices(raw.pricing?.cardmarket)),
    ...optional('ratioEdition1', toRatioEdition1(raw.pricing?.tcgplayer)),
  };
}

export function toVariants(raw: TcgdexApiVariants): TcgdexVariants {
  return {
    normal: raw.normal === true,
    reverse: raw.reverse === true,
    holo: raw.holo === true,
    firstEdition: raw.firstEdition === true,
  };
}

/** `undefined` sans prix, ou si la devise n'est pas l'euro. */
export function toCardmarketPrices(
  raw: TcgdexApiCardmarketPricing | null | undefined,
): CardmarketPrices | undefined {
  if (!raw || raw.unit !== 'EUR') {
    return undefined;
  }
  return {
    updated: raw.updated,
    ...optional('idProduct', finite(raw.idProduct) ?? undefined),
    normal: {
      avg: price(raw.avg),
      low: price(raw.low),
      trend: price(raw.trend),
      avg1: price(raw.avg1),
      avg7: price(raw.avg7),
      avg30: price(raw.avg30),
    },
    holo: {
      avg: price(raw['avg-holo']),
      low: price(raw['low-holo']),
      trend: price(raw['trend-holo']),
      avg1: price(raw['avg1-holo']),
      avg7: price(raw['avg7-holo']),
      avg30: price(raw['avg30-holo']),
    },
  };
}

/**
 * Prix de l'Édition 1 rapporté à celui de l'illimitée, d'après TCGplayer (ADR 0053) : un
 * rapport, sans unité. `undefined` si l'un des deux manque, ou si la carte est cotée à la
 * fois en holo et en non-holo (on ne saurait pas quel rapport prendre).
 */
export function toRatioEdition1(
  raw: TcgdexApiTcgplayerPricing | null | undefined,
): number | undefined {
  if (!raw) return undefined;
  const ratios = [
    ratio(raw['1st-edition'], raw.unlimited),
    ratio(raw['1st-edition-holofoil'], raw['unlimited-holofoil']),
  ].filter((r) => r !== null);
  return ratios.length === 1 ? ratios[0] : undefined;
}

function ratio(
  edition1: TcgdexApiTcgplayerPrice | null | undefined,
  illimitee: TcgdexApiTcgplayerPrice | null | undefined,
): number | null {
  const a = price(edition1?.marketPrice);
  const b = price(illimitee?.marketPrice);
  return a && b ? a / b : null;
}

/** Un prix négatif ou non numérique est une donnée invalide : `null`. */
function price(value: unknown): number | null {
  const n = finite(value);
  return n !== null && n >= 0 ? n : null;
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function count(value: unknown): number {
  const n = finite(value);
  return n !== null && n >= 0 ? Math.floor(n) : 0;
}

function nonEmpty(value: string | undefined): string | undefined {
  return value?.trim() ? value : undefined;
}

/** `{ key: value }`, ou `{}` si la valeur est absente : pas de clés à `undefined`. */
function optional<K extends string, V>(key: K, value: V | undefined): Partial<Record<K, V>> {
  return value === undefined ? {} : ({ [key]: value } as Record<K, V>);
}
