/**
 * Collection fictive pour mesurer le Trésor (ADR 0047, E9-02) : `nombre` lignes à
 * l'historique plein (50 points), toujours les mêmes pour une graine donnée. Sert au banc
 * sur PC (`npm run banc:tresor`) et à la page du banc sur la tablette.
 */

import {
  CollectionCard,
  MAX_PRICE_HISTORY,
  PricePoint,
  VARIANTS,
} from '../../../data/cartes/collection-card.models';

/** Taille de référence de l'ADR 0047. */
export const LIGNES_REFERENCE = 50_000;
/** Budget du calcul sur la tablette, hors transfert vers le worker (ms). */
export const BUDGET_CALCUL_MS = 150;

const JOUR_MS = 24 * 60 * 60 * 1000;
const RARETES = ['Commune', 'Peu commune', 'Rare', 'Holo rare', 'Double rare', 'Ultra rare', 'Illustration rare', 'Secrète'];
const TYPES = ['Feu', 'Eau', 'Plante', 'Électrique', 'Psy', 'Combat', 'Obscurité', 'Métal', 'Dragon', 'Incolore'];

/** Générateur pseudo-aléatoire à graine (mulberry32). */
function aleatoire(graine: number): () => number {
  let a = graine;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * `nombre` lignes ajoutées dans les 18 derniers mois, un historique de 50 points sur leur
 * vie dans la collection, quelques prix vérifiés et quelques cartes sans prix.
 */
export function genererCollection(
  nombre: number,
  maintenant: Date,
  graine = 47,
): CollectionCard[] {
  const hasard = aleatoire(graine);
  const entier = (n: number) => Math.floor(hasard() * n);
  const prix = () =>
    Math.round((hasard() < 0.6 ? hasard() : hasard() < 0.9 ? hasard() * 20 : hasard() * 400) * 100) / 100 +
    0.02;
  const fin = maintenant.getTime();
  const cartes: CollectionCard[] = [];
  for (let i = 0; i < nombre; i++) {
    const ajout = fin - entier(540 * JOUR_MS);
    const pas = Math.max(1, Math.floor((fin - ajout) / MAX_PRICE_HISTORY));
    const historique: PricePoint[] = [];
    let base = prix();
    for (let p = 0; p < MAX_PRICE_HISTORY; p++) {
      base = Math.max(0.02, Math.round(base * (0.9 + hasard() * 0.2) * 100) / 100);
      historique.push({ eur: base, date: new Date(Math.min(ajout + p * pas, fin - 1)) });
    }
    const sansPrix = hasard() < 0.05;
    const verifie = hasard() < 0.05;
    const serie = entier(160);
    cartes.push({
      id: `ligne-${i}`,
      tcgdexId: `serie${serie}-${entier(250)}`,
      setId: `serie${serie}`,
      localId: String(entier(250)),
      name: `Pokémon ${entier(1000)}`,
      imageUrl: '',
      variant: VARIANTS[entier(VARIANTS.length)],
      quantity: hasard() < 0.2 ? 2 + entier(4) : 1,
      addedAt: new Date(ajout),
      estimatedPrice: sansPrix
        ? null
        : { eur: base, source: 'cardmarket', fetchedAt: new Date(fin - entier(JOUR_MS)) },
      ...(verifie ? { verifiedPrice: { eur: prix(), verifiedAt: new Date(fin - entier(300 * JOUR_MS)) } } : {}),
      priceHistory: sansPrix ? [] : historique,
      details: {
        category: 'Pokémon',
        rarity: RARETES[entier(RARETES.length)],
        types: [TYPES[entier(TYPES.length)]],
      },
    });
  }
  return cartes;
}

/** Médiane d'une série de mesures (ms). */
export function mediane(valeurs: readonly number[]): number {
  if (valeurs.length === 0) return Number.NaN;
  const tries = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(tries.length / 2);
  return tries.length % 2 ? tries[milieu] : (tries[milieu - 1] + tries[milieu]) / 2;
}
