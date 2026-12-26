import { MAX_PRICE_HISTORY, PricePoint } from '../cartes/collection-card.models';

/** Montant en centimes entiers : compare des euros sans piège d'arrondi flottant (0,1 + 0,2). */
export function enCentimes(eur: number): number {
  return Math.round(eur * 100);
}

/** Écart minimal pour qu'un nouveau prix compte comme un changement (ADR 0048). */
export const SEUIL_CHANGEMENT = { relatif: 0.05, centimes: 10 } as const;

/**
 * Vrai si `nouveau` s'écarte de `ancien` d'au moins 5 % ET 0,10 € (ADR 0048) : les
 * tendances Cardmarket bougent de quelques centimes presque chaque jour, ces écarts ne
 * sont ni écrits ni gardés dans l'historique.
 */
export function changementNotable(ancien: number, nouveau: number): boolean {
  const avant = enCentimes(ancien);
  const ecart = Math.abs(enCentimes(nouveau) - avant);
  return ecart >= SEUIL_CHANGEMENT.centimes && ecart >= avant * SEUIL_CHANGEMENT.relatif;
}

/**
 * Nouvel historique des prix d'une carte (ADR 0004) : une entrée `{ eur, date }` est ajoutée
 * à la fin seulement si le prix s'écarte notablement de la dernière entrée (5 % et 0,10 €,
 * ADR 0048, voir `changementNotable`) ; au plus
 * `MAX_PRICE_HISTORY` entrées, les plus anciennes étant retirées.
 *
 * Un prix absent (`null`, pas de prix Cardmarket, ADR 0019) ou invalide n'ajoute rien :
 * l'historique ne garde que des prix connus.
 *
 * L'historique reçu (du plus ancien au plus récent) n'est jamais modifié.
 */
export function ajouterAuHistorique(
  historique: readonly PricePoint[],
  eur: number | null | undefined,
  date: Date,
): PricePoint[] {
  const dernier = historique.at(-1);
  const prixValide = typeof eur === 'number' && Number.isFinite(eur) && eur >= 0;
  const change = prixValide && (!dernier || changementNotable(dernier.eur, eur));
  const suivant = change ? [...historique, { eur, date }] : [...historique];
  return suivant.slice(-MAX_PRICE_HISTORY);
}
