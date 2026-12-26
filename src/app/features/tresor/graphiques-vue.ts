/**
 * Textes et données du bloc « Graphiques » de l'écran Trésor (E9-05, ADR 0047) : la courbe,
 * les tranches de prix et « Valeur par… ». Fonctions pures : le calcul (`calculerTresor`)
 * donne des agrégats bruts, ces fonctions les mettent en mots pour les composants SVG.
 */

import { Barre, Repartition, Tresor, TranchePrix } from './calculs/calcul-tresor';
import { BarreHorizontale, BarreVerticale, PointDate } from './graphiques/graphiques-geometrie';

/** Découpages proposés par les puces de « Valeur par… », dans l'ordre des puces. */
export type Decoupage = 'rarete' | 'type' | 'serie' | 'mois';

export const DECOUPAGES: readonly Decoupage[] = ['rarete', 'type', 'serie', 'mois'];

/** Découpage demandé par un raccourci (`/tresor?par=serie`, E9-08) ; `null` s'il est inconnu. */
export function decoupageDepuis(par: string | null | undefined): Decoupage | null {
  return DECOUPAGES.find((d) => d === par) ?? null;
}

export const LIBELLES_DECOUPAGE: Readonly<Record<Decoupage, string>> = {
  rarete: 'Rareté',
  type: 'Type',
  serie: 'Série',
  mois: "Mois d'ajout",
};

/**
 * Nombre de points (semaines) en dessous duquel la courbe ne dirait rien : un message la
 * remplace tant que l'historique est trop court.
 */
export const POINTS_COURBE_MIN = 3;

/** Message affiché à la place d'une courbe trop courte. */
export const COURBE_TROP_COURTE =
  'La courbe se dessinera au fil des semaines, à chaque relevé des prix.';

/** Rareté TCGdex → niveau de couleur de l'app (`--rarete-…` du thème). */
const NIVEAUX_RARETE: Readonly<Record<string, 'commune' | 'rare' | 'ultra' | 'secrete'>> = {
  Commune: 'commune',
  'Peu Commune': 'commune',
  Rare: 'rare',
  'Holo Rare': 'rare',
  'Rare Holo': 'rare',
  'Double rare': 'ultra',
  'Holo Rare V': 'ultra',
  'Holo Rare VMAX': 'ultra',
  'Holo Rare VSTAR': 'ultra',
  'Ultra Rare': 'ultra',
  'Illustration rare': 'ultra',
  'Shiny rare': 'ultra',
  'Illustration spéciale rare': 'secrete',
  'Hyper rare': 'secrete',
  'Méga Hyper Rare': 'secrete',
};

/** Couleur d'une rareté, prise dans le thème ; `undefined` (couleur par défaut) si inconnue. */
export function couleurRarete(rarete: string | null): string | undefined {
  const niveau = rarete ? NIVEAUX_RARETE[rarete] : undefined;
  return niveau ? `var(--rarete-${niveau})` : undefined;
}

const nombres = new Intl.NumberFormat('fr-FR');
const moisAnnee = new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric' });

/** « AAAA-MM » → « déc. 2026 » ; la clé telle quelle si elle n'a pas cette forme. */
export function libelleMois(cle: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(cle);
  if (!m) {
    return cle;
  }
  return moisAnnee.format(new Date(Number(m[1]), Number(m[2]) - 1, 1));
}

/**
 * Points de la courbe pour `app-courbe`, ou `null` si l'historique est trop court ou
 * toujours nul (aucune carte n'a encore de prix) : un trait plat à 0 € ne dirait rien.
 */
export function courbeVue(t: Pick<Tresor, 'courbe'>): PointDate[] | null {
  if (t.courbe.length < POINTS_COURBE_MIN || t.courbe.every((p) => p.valeurEur === 0)) {
    return null;
  }
  return t.courbe.map((p) => ({ date: new Date(p.date), valeur: p.valeurEur }));
}

/** « < 1 € », « 1 à 5 € », « 5 à 20 € », « ≥ 20 € ». */
export function libelleTranche(t: Pick<TranchePrix, 'deEur' | 'aEur'>): string {
  if (t.aEur === null) {
    return `≥ ${nombres.format(t.deEur)} €`;
  }
  if (t.deEur === 0) {
    return `< ${nombres.format(t.aEur)} €`;
  }
  return `${nombres.format(t.deEur)} à ${nombres.format(t.aEur)} €`;
}

/**
 * Exemplaires par tranche de prix, la plus chère en or ; `null` si aucun exemplaire n'a de
 * prix (le graphique ne montrerait que des zéros).
 */
export function tranchesVue(t: Pick<Tresor, 'tranches'>): BarreVerticale[] | null {
  if (!t.tranches.some((tr) => tr.exemplaires > 0)) {
    return null;
  }
  return t.tranches.map((tr) => ({
    libelle: libelleTranche(tr),
    valeur: tr.exemplaires,
    enAvant: tr.aEur === null,
  }));
}

/** Libellé d'une catégorie de « Valeur par… ». `noms` : nom des séries par `setId`. */
export function libelleCategorie(
  decoupage: Decoupage,
  cle: string | null,
  noms: ReadonlyMap<string, string>,
): string {
  if (cle === null) {
    return decoupage === 'rarete' ? 'Sans rareté' : 'Inconnu';
  }
  switch (decoupage) {
    case 'serie':
      return noms.get(cle) ?? cle;
    case 'mois':
      return libelleMois(cle);
    default:
      return cle;
  }
}

function barre(
  decoupage: Decoupage,
  b: Barre,
  noms: ReadonlyMap<string, string>,
): BarreHorizontale {
  const libelle = libelleCategorie(decoupage, b.cle, noms);
  const couleur = decoupage === 'rarete' ? couleurRarete(b.cle) : undefined;
  return couleur ? { libelle, valeur: b.valeurEur, couleur } : { libelle, valeur: b.valeurEur };
}

/**
 * Barres de « Valeur par… » pour un découpage : au plus 8 catégories, puis « Autres » qui
 * regroupe le reste. Les mois restent dans l'ordre du temps, avec « Autres » (les plus
 * anciens) en tête ; les autres découpages vont de la plus grande valeur à la plus petite.
 */
export function repartitionVue(
  decoupage: Decoupage,
  r: Repartition,
  noms: ReadonlyMap<string, string> = new Map(),
): BarreHorizontale[] {
  const barres = r.barres.map((b) => barre(decoupage, b, noms));
  if (!r.autres) {
    return barres;
  }
  const autres: BarreHorizontale = {
    libelle: `Autres (${nombres.format(r.autres.categories)})`,
    valeur: r.autres.valeurEur,
  };
  return decoupage === 'mois' ? [autres, ...barres] : [...barres, autres];
}

/** Titre du graphique « Valeur par… » pour un découpage, repris par son libellé accessible. */
export function titreRepartition(decoupage: Decoupage): string {
  return `Valeur par ${LIBELLES_DECOUPAGE[decoupage].toLowerCase()}`;
}
