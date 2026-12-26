/**
 * Entrée du Trésor en colonnes, pour le Web Worker (ADR 0047, E9-02). Copier 50 000 objets
 * `LigneTresor` vers le worker coûte plus d'une seconde sur le fil de l'interface (clonage
 * structuré, mesuré par `npm run banc:tresor`). En colonnes, les nombres voyagent dans des
 * tableaux typés transférés sans copie, et chaque champ texte en une seule chaîne ; le worker
 * reconstitue les lignes de son côté.
 */

import { CollectionCard, Variant } from '../../../data/cartes/collection-card.models';
import { prixAffiche } from '../../collection/collection-vue';
import { EntreeTresor, LigneTresor, enCentimes } from '../calculs/entree-tresor';

/** Sépare les valeurs d'un champ texte. */
const SEPARATEUR = '\u001f';
/** Valeur `null` d'un champ texte. */
const NUL = '\u001e';

const CHAMPS_TEXTE = [
  'id',
  'tcgdexId',
  'nom',
  'setId',
  'localId',
  'imageUrl',
  'variant',
  'rarete',
  'type',
] as const;
type ChampTexte = (typeof CHAMPS_TEXTE)[number];

/** L'entrée du Trésor, en colonnes. Les `null` numériques sont des `NaN`. */
export interface EntreeColonnes {
  maintenant: number;
  nombre: number;
  textes: Record<ChampTexte, string>;
  quantite: Float64Array;
  ajouteeLe: Float64Array;
  prix: Float64Array;
  estimation: Float64Array;
  prixVerifie: Float64Array;
  verifieLe: Float64Array;
  /** Début de l'historique de la ligne i dans `datesHistorique` ; `nombre + 1` valeurs. */
  debutHistorique: Uint32Array;
  datesHistorique: Float64Array;
  prixHistorique: Float64Array;
}

/** Ce qu'il faut transférer (sans copie) avec `postMessage`. */
export function aTransferer(entree: EntreeColonnes): ArrayBuffer[] {
  return [
    entree.quantite,
    entree.ajouteeLe,
    entree.prix,
    entree.estimation,
    entree.prixVerifie,
    entree.verifieLe,
    entree.debutHistorique,
    entree.datesHistorique,
    entree.prixHistorique,
  ].map((t) => t.buffer as ArrayBuffer);
}

const ouNul = (v: number): number | null => (Number.isNaN(v) ? null : v);

/** Lignes converties entre deux retours à l'interface (`versEntreeColonnesParTranches`). */
export const LIGNES_PAR_TRANCHE = 1000;

/** Même règle que `versLigneTresor` (E9-01), écrite directement dans les colonnes. */
export function versEntreeColonnes(
  cartes: readonly CollectionCard[],
  maintenant: Date,
): EntreeColonnes {
  const etapes = convertir(cartes, maintenant, Number.POSITIVE_INFINITY);
  let etape = etapes.next();
  while (!etape.done) etape = etapes.next();
  return etape.value;
}

/**
 * Comme `versEntreeColonnes`, mais rend la main à l'interface (`ceder`) toutes les
 * `LIGNES_PAR_TRANCHE` lignes : sur une tablette, 50 000 lignes figeraient l'écran.
 */
export async function versEntreeColonnesParTranches(
  cartes: readonly CollectionCard[],
  maintenant: Date,
  ceder: () => Promise<void> = cederALInterface,
): Promise<EntreeColonnes> {
  const etapes = convertir(cartes, maintenant, LIGNES_PAR_TRANCHE);
  let etape = etapes.next();
  while (!etape.done) {
    await ceder();
    etape = etapes.next();
  }
  return etape.value;
}

/** Laisse passer les événements en attente (toucher, défilement, rendu). */
export function cederALInterface(): Promise<void> {
  const planificateur = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (planificateur?.yield) return planificateur.yield();
  return new Promise((resoudre) => setTimeout(resoudre));
}

/** La conversion, interrompue (`yield`) toutes les `tranche` lignes. */
function* convertir(
  cartes: readonly CollectionCard[],
  maintenant: Date,
  tranche: number,
): Generator<void, EntreeColonnes> {
  const n = cartes.length;
  let points = 0;
  for (const c of cartes) points += c.priceHistory.length;

  // Textes joints tranche par tranche : une seule jointure de 50 000 valeurs par champ
  // figerait l'interface à la fin de la conversion.
  const morceaux = Object.fromEntries(CHAMPS_TEXTE.map((c) => [c, [] as string[]])) as Record<
    ChampTexte,
    string[]
  >;
  const textes = Object.fromEntries(CHAMPS_TEXTE.map((c) => [c, [] as string[]])) as Record<
    ChampTexte,
    string[]
  >;
  const joindreTranche = () => {
    for (const c of CHAMPS_TEXTE) {
      if (textes[c].length > 0) morceaux[c].push(textes[c].join(SEPARATEUR));
      textes[c] = [];
    }
  };
  const quantite = new Float64Array(n);
  const ajouteeLe = new Float64Array(n);
  const prix = new Float64Array(n);
  const estimation = new Float64Array(n);
  const prixVerifie = new Float64Array(n);
  const verifieLe = new Float64Array(n);
  const debutHistorique = new Uint32Array(n + 1);
  const datesHistorique = new Float64Array(points);
  const prixHistorique = new Float64Array(points);

  if (n > tranche) yield;

  let p = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0 && i % tranche === 0) {
      joindreTranche();
      yield;
    }
    const c = cartes[i];
    textes.id.push(c.id);
    textes.tcgdexId.push(c.tcgdexId);
    textes.nom.push(c.name);
    textes.setId.push(c.setId);
    textes.localId.push(c.localId);
    textes.imageUrl.push(c.imageUrl);
    textes.variant.push(c.variant);
    textes.rarete.push(c.details?.rarity ?? NUL);
    textes.type.push(c.details ? (c.details.types[0] ?? c.details.category ?? NUL) : NUL);
    quantite[i] = c.quantity;
    ajouteeLe[i] = c.addedAt.getTime();
    const affiche = prixAffiche(c);
    prix[i] = affiche === null ? Number.NaN : enCentimes(affiche);
    estimation[i] = c.estimatedPrice ? enCentimes(c.estimatedPrice.eur) : Number.NaN;
    prixVerifie[i] = c.verifiedPrice ? enCentimes(c.verifiedPrice.eur) : Number.NaN;
    verifieLe[i] = c.verifiedPrice ? c.verifiedPrice.verifiedAt.getTime() : Number.NaN;

    debutHistorique[i] = p;
    const historique = c.priceHistory;
    const debut = p;
    let trie = true;
    for (let k = 0; k < historique.length; k++) {
      const t = historique[k].date.getTime();
      if (k > 0 && t < datesHistorique[p - 1]) trie = false;
      datesHistorique[p] = t;
      prixHistorique[p] = enCentimes(historique[k].eur);
      p++;
    }
    if (!trie) trierHistorique(datesHistorique, prixHistorique, debut, p);
  }
  debutHistorique[n] = p;
  joindreTranche();

  return {
    maintenant: maintenant.getTime(),
    nombre: n,
    textes: Object.fromEntries(
      CHAMPS_TEXTE.map((c) => [c, morceaux[c].join(SEPARATEUR)]),
    ) as Record<ChampTexte, string>,
    quantite,
    ajouteeLe,
    prix,
    estimation,
    prixVerifie,
    verifieLe,
    debutHistorique,
    datesHistorique,
    prixHistorique,
  };
}

/** Tri stable par date d'un historique rangé dans les colonnes, de `debut` à `fin` exclu. */
function trierHistorique(dates: Float64Array, prix: Float64Array, debut: number, fin: number): void {
  const paires = [];
  for (let k = debut; k < fin; k++) paires.push([dates[k], prix[k]] as const);
  paires.sort((a, b) => a[0] - b[0]);
  for (let k = 0; k < paires.length; k++) {
    dates[debut + k] = paires[k][0];
    prix[debut + k] = paires[k][1];
  }
}

/** Lignes du Trésor reconstituées depuis les colonnes (côté worker). */
export function depuisColonnes(e: EntreeColonnes): EntreeTresor {
  const n = e.nombre;
  const texte = (c: ChampTexte): string[] => (n === 0 ? [] : e.textes[c].split(SEPARATEUR));
  const id = texte('id');
  const tcgdexId = texte('tcgdexId');
  const nom = texte('nom');
  const setId = texte('setId');
  const localId = texte('localId');
  const imageUrl = texte('imageUrl');
  const variant = texte('variant');
  const rarete = texte('rarete');
  const type = texte('type');
  const lignes = new Array<LigneTresor>(n);
  for (let i = 0; i < n; i++) {
    const debut = e.debutHistorique[i];
    const fin = e.debutHistorique[i + 1];
    lignes[i] = {
      id: id[i],
      tcgdexId: tcgdexId[i],
      nom: nom[i],
      setId: setId[i],
      localId: localId[i],
      imageUrl: imageUrl[i],
      variant: variant[i] as Variant,
      quantite: e.quantite[i],
      ajouteeLe: e.ajouteeLe[i],
      prix: ouNul(e.prix[i]),
      estimation: ouNul(e.estimation[i]),
      prixVerifie: ouNul(e.prixVerifie[i]),
      verifieLe: ouNul(e.verifieLe[i]),
      datesHistorique: e.datesHistorique.subarray(debut, fin),
      prixHistorique: e.prixHistorique.subarray(debut, fin),
      rarete: rarete[i] === NUL ? null : rarete[i],
      type: type[i] === NUL ? null : type[i],
    };
  }
  return { maintenant: e.maintenant, lignes };
}
