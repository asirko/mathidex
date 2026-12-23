import { MAX_PRICE_HISTORY, PricePoint } from '../cartes/collection-card.models';

/** Montant en centimes entiers : compare des euros sans piège d'arrondi flottant (0,1 + 0,2). */
export function enCentimes(eur: number): number {
  return Math.round(eur * 100);
}

/**
 * Nouvel historique des prix d'une carte (ADR 0004) : une entrée `{ eur, date }` est ajoutée
 * à la fin seulement si le prix diffère, au centime près, de la dernière entrée ; au plus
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
  const change = prixValide && (!dernier || enCentimes(dernier.eur) !== enCentimes(eur));
  const suivant = change ? [...historique, { eur, date }] : [...historique];
  return suivant.slice(-MAX_PRICE_HISTORY);
}
