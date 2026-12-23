import { EstimatedPrice, Variant } from '../cartes/collection-card.models';
import { CardmarketPriceStats, CardmarketPrices } from '../tcgdex/tcgdex.models';

/**
 * Prix estimé d'une carte de la collection d'après les prix Cardmarket de TCGdex (ADR 0022) :
 * la tendance (`trend`), sinon la moyenne sur 30 jours (`avg30`).
 *
 * - `normal`, `holo` : prix de la carte elle-même ;
 * - `reverse` : prix de la reverse (champs `-holo` de TCGdex), sans repli ;
 * - `firstEdition` : `null`, Cardmarket n'a pas de prix propre à l'Édition 1 via TCGdex.
 *
 * `null` aussi sans prix exploitable : absent, invalide ou à 0 (pas de faux 0 €, ADR 0019).
 */
export function prixEstime(
  prix: CardmarketPrices | undefined,
  variant: Variant,
  fetchedAt: Date,
): EstimatedPrice | null {
  if (!prix) return null;
  const stats = statsDeLaVariante(prix, variant);
  const eur = stats && (positif(stats.trend) ?? positif(stats.avg30));
  return eur ? { eur, source: 'cardmarket', fetchedAt } : null;
}

function statsDeLaVariante(prix: CardmarketPrices, variant: Variant): CardmarketPriceStats | null {
  switch (variant) {
    case 'normal':
    case 'holo':
      return prix.normal;
    case 'reverse':
      return prix.holo;
    case 'firstEdition':
      return null;
  }
}

function positif(valeur: number | null | undefined): number | null {
  return typeof valeur === 'number' && Number.isFinite(valeur) && valeur > 0 ? valeur : null;
}
