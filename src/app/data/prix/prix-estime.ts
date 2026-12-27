import { EstimatedPrice, Variant } from '../cartes/collection-card.models';
import { CardmarketPriceStats, CardmarketPrices, TcgdexCard } from '../tcgdex/tcgdex.models';

/**
 * Prix estimé d'une carte de la collection d'après les prix Cardmarket de TCGdex (ADR 0022) :
 * la tendance (`trend`), sinon la moyenne sur 30 jours (`avg30`).
 *
 * - `normal`, `holo` : prix de la carte elle-même ;
 * - `reverse` : prix de la reverse (champs `-holo` de TCGdex), sans repli ;
 * - `firstEdition` : approximation (ADR 0053), le prix de la carte × l'écart de prix entre
 *   Édition 1 et illimitée chez TCGplayer. `null` sans cet écart, ou s'il est inférieur à 1
 *   (une Édition 1 moins chère que l'illimitée : trop peu de ventes pour s'y fier).
 *
 * `null` aussi sans prix exploitable : absent, invalide ou à 0 (pas de faux 0 €, ADR 0019).
 */
export function prixEstime(
  fiche: Pick<TcgdexCard, 'cardmarket' | 'ratioEdition1'> | undefined,
  variant: Variant,
  fetchedAt: Date,
): EstimatedPrice | null {
  if (!fiche?.cardmarket) return null;
  const stats = statsDeLaVariante(fiche.cardmarket, variant);
  const cote = positif(stats.trend) ?? positif(stats.avg30);
  if (cote === null) return null;
  const eur = variant === 'firstEdition' ? prixEdition1(cote, fiche.ratioEdition1) : cote;
  return eur ? { eur, source: 'cardmarket', fetchedAt } : null;
}

function statsDeLaVariante(prix: CardmarketPrices, variant: Variant): CardmarketPriceStats {
  switch (variant) {
    case 'normal':
    case 'holo':
    case 'firstEdition':
      return prix.normal;
    case 'reverse':
      return prix.holo;
  }
}

/** Au centime près, comme les prix de Cardmarket. */
function prixEdition1(cote: number, ratio: number | undefined): number | null {
  return ratio !== undefined && ratio >= 1 ? Math.round(cote * ratio * 100) / 100 : null;
}

function positif(valeur: number | null | undefined): number | null {
  return typeof valeur === 'number' && Number.isFinite(valeur) && valeur > 0 ? valeur : null;
}
