// Collection FICTIVE de N lignes, pour mesurer l'effet du volume (banc de volumétrie).
// Déterministe (graine) : deux lancements donnent la même collection.
// Utilisé par le banc Node (perf/) et par le remplissage des émulateurs.

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
export function aleatoire(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TYPES = ['Feu', 'Eau', 'Plante', 'Électrique', 'Psy', 'Combat', 'Obscurité', 'Métal', 'Incolore', 'Dragon', 'Fée'];
const RARETES = ['Commune', 'Peu Commune', 'Rare', 'Holo Rare', 'Double rare', 'Illustration rare', 'Ultra Rare', 'Illustration spéciale rare', 'Hyper rare'];
const ETATS = ['mint', 'nearMint', 'excellent', 'good', 'lightPlayed', 'played', 'poor'];
const JOUR = 24 * 3600 * 1000;

/** Réserve synthétique de cartes distinctes (le banc Node n'a pas besoin de vraies cartes). */
export function reserveSynthetique(taille) {
  return Array.from({ length: taille }, (_, i) => {
    const setId = `set${String(Math.floor(i / 200)).padStart(3, '0')}`;
    const localId = String((i % 200) + 1).padStart(3, '0');
    return { id: `${setId}-${localId}`, setId, localId, name: `Pokémon ${i}`, image: `https://assets.tcgdex.net/fr/x/${setId}/${localId}` };
  });
}

/** Choix pondéré : `poids` = [[valeur, poids], …]. */
function pondere(hasard, poids) {
  const total = poids.reduce((s, [, p]) => s + p, 0);
  let r = hasard() * total;
  for (const [valeur, p] of poids) {
    r -= p;
    if (r <= 0) return valeur;
  }
  return poids.at(-1)[0];
}

/**
 * N lignes de collection (modèle CLAUDE.md), dates en `Date`.
 * - environ 60 % de cartes distinctes : le reste, ce sont d'autres versions ou d'autres états ;
 * - 90 % ont une estimation, relevée HIER : le passage quotidien les relira toutes ;
 * - historique de 0 à 50 points (`historiquePlein` : toujours 50, le pire cas).
 *
 * @param {number} n
 * @param {{ reserve?: {id:string,setId:string,localId:string,name:string,image:string}[], graine?: number, maintenant?: Date, historiquePlein?: boolean }} [options]
 * @returns {{ id: string, donnees: Record<string, unknown> }[]}
 */
export function genererCollection(n, options = {}) {
  const maintenant = options.maintenant ?? new Date();
  const hasard = aleatoire(options.graine ?? 42);
  const reserve = options.reserve ?? reserveSynthetique(Math.max(1, Math.round(n * 0.6)));
  const hier = new Date(maintenant.getTime() - JOUR);
  const lignes = [];
  for (let i = 0; i < n; i++) {
    const carte = reserve[Math.floor(hasard() * reserve.length)];
    // Prix log-normal : beaucoup de cartes à quelques centimes, quelques-unes à des centaines d'euros.
    const prix = Math.round(Math.exp(-1.5 + hasard() * hasard() * 8) * 100) / 100;
    const nbPoints = options.historiquePlein ? 50 : Math.floor(hasard() * 51);
    const historique = [];
    let p = prix;
    for (let k = nbPoints - 1; k >= 0; k--) {
      historique.unshift({ eur: Math.round(p * 100) / 100, date: new Date(hier.getTime() - k * 2 * JOUR) });
      p = Math.max(0.02, p * (0.95 + hasard() * 0.1));
    }
    const donnees = {
      tcgdexId: carte.id,
      setId: carte.setId,
      localId: carte.localId,
      name: carte.name,
      imageUrl: carte.image,
      variant: pondere(hasard, [['normal', 70], ['reverse', 20], ['holo', 8], ['firstEdition', 2]]),
      quantity: pondere(hasard, [[1, 60], [2, 20], [3, 10], [4, 10]]),
      addedAt: new Date(maintenant.getTime() - Math.floor(hasard() * 730) * JOUR),
      estimatedPrice: hasard() < 0.9 ? { eur: prix, source: 'cardmarket', fetchedAt: hier } : null,
      priceHistory: historique,
      details: {
        category: 'Pokémon',
        rarity: RARETES[Math.floor(hasard() * RARETES.length)],
        types: [TYPES[Math.floor(hasard() * TYPES.length)]],
      },
    };
    if (hasard() < 0.3) donnees.condition = ETATS[Math.floor(hasard() * ETATS.length)];
    if (hasard() < 0.03) donnees.verifiedPrice = { eur: prix, verifiedAt: hier };
    lignes.push({ id: `v${String(i).padStart(6, '0')}`, donnees });
  }
  return lignes;
}
