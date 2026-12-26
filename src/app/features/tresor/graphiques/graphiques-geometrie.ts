/**
 * Géométrie des graphiques SVG faits maison (E9-04, ADR 0047) : échelles, graduations
 * « rondes », positions des barres et chemins de la courbe. Fonctions pures.
 *
 * Les coordonnées sont celles du `viewBox` : le SVG s'étire ensuite sur toute la largeur de
 * son conteneur. La taille du texte (`TAILLE_TEXTE`) est la même que dans le module
 * `graphique` des styles.
 */

/** Taille du texte des graphiques, en unités du `viewBox` (voir `_graphique.scss`). */
export const TAILLE_TEXTE = 14;

/** Largeur par défaut d'un graphique, en unités du `viewBox`. */
export const LARGEUR = 480;

/** Hauteur par défaut de la courbe et des barres verticales. */
export const HAUTEUR = 220;

/** Hauteur d'une ligne des barres horizontales. */
export const HAUTEUR_LIGNE = 36;

/** Une valeur à une date : un point de la courbe. */
export interface PointDate {
  date: Date;
  valeur: number;
}

/** Une barre verticale : sa catégorie, sa valeur et, au besoin, mise en avant (en or). */
export interface BarreVerticale {
  libelle: string;
  valeur: number;
  enAvant?: boolean;
}

/**
 * Une barre horizontale : son libellé, sa valeur et, au besoin, sa couleur, une valeur CSS
 * prise dans le thème (`var(--rarete-rare)`), jamais une couleur en dur.
 */
export interface BarreHorizontale {
  libelle: string;
  valeur: number;
  couleur?: string;
}

/** Formatage d'une valeur pour l'affichage (euros, nombre d'exemplaires…). */
export type Format = (valeur: number) => string;

/** Arrondi au dixième : des chemins SVG courts, sans `0.30000000000000004`. */
export function arrondir(v: number): number {
  return Math.round(v * 10) / 10;
}

/** Valeur affichable : négative, infinie ou absente, elle compte pour 0. */
export function valeurSure(v: number): number {
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/** Largeur approchée d'un texte, faute de pouvoir le mesurer sans le dessiner. */
export function largeurTexte(texte: string, taille = TAILLE_TEXTE): number {
  return texte.length * taille * 0.58;
}

/** Texte raccourci par « … » pour tenir dans `largeurMax`. */
export function tronquer(texte: string, largeurMax: number, taille = TAILLE_TEXTE): string {
  if (largeurTexte(texte, taille) <= largeurMax) {
    return texte;
  }
  const garde = Math.max(1, Math.floor(largeurMax / (taille * 0.58)) - 1);
  return `${texte.slice(0, garde).trimEnd()}…`;
}

/** Pas « rond » (1, 2, 2,5 ou 5 × 10ⁿ) au moins égal à `brut`. */
export function pasRond(brut: number): number {
  if (!(brut > 0) || !Number.isFinite(brut)) {
    return 1;
  }
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const facteur = brut / puissance;
  const multiple =
    facteur <= 1 ? 1 : facteur <= 2 ? 2 : facteur <= 2.5 ? 2.5 : facteur <= 5 ? 5 : 10;
  return multiple * puissance;
}

/**
 * Graduations de l'axe des valeurs, de 0 à un maximum rond qui couvre `max`, en `cible`
 * intervalles environ. Sans valeur positive, l'axe va de 0 à 1.
 */
export function graduations(max: number, cible = 4): number[] {
  const pas = pasRond(valeurSure(max) / cible);
  const haut = Math.max(pas, Math.ceil(valeurSure(max) / pas - 1e-9) * pas);
  const valeurs: number[] = [];
  for (let i = 0; i * pas <= haut + 1e-9; i++) {
    valeurs.push(Math.round(i * pas * 1e6) / 1e6);
  }
  return valeurs;
}

/** Échelle linéaire : `domaine` vers `plage`. Un domaine vide donne le milieu de la plage. */
export function echelle(
  [d0, d1]: [number, number],
  [p0, p1]: [number, number],
): (v: number) => number {
  if (d1 === d0) {
    return () => (p0 + p1) / 2;
  }
  return (v) => p0 + ((v - d0) / (d1 - d0)) * (p1 - p0);
}

const eurosRonds = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});
const eurosCentimes = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

/** Montant d'une graduation : « 50 € », mais « 2,50 € » pour un pas plus fin que l'euro. */
export function formaterEurosAxe(eur: number): string {
  return Number.isInteger(eur) ? eurosRonds.format(eur) : eurosCentimes.format(eur);
}

const mois = new Intl.DateTimeFormat('fr-FR', { month: 'short' });

/** Une graduation de l'axe des valeurs, à sa hauteur. */
export interface Graduation {
  valeur: number;
  texte: string;
  y: number;
}

/** Un libellé de mois sous la courbe. */
export interface LibelleMois {
  texte: string;
  x: number;
}

export interface Position {
  x: number;
  y: number;
}

export interface GeometrieCourbe {
  largeur: number;
  hauteur: number;
  /** Bords de la zone de tracé. */
  gauche: number;
  droite: number;
  base: number;
  graduations: Graduation[];
  mois: LibelleMois[];
  /** Chemin de la ligne, vide sous deux points. */
  ligne: string;
  /** Chemin de l'aire sous la ligne, vide sous deux points. */
  aire: string;
  /** Dernier point, marqué ; `null` sans point. */
  dernier: Position | null;
}

/**
 * Géométrie de la courbe : abscisse proportionnelle au temps, ordonnée de 0 au maximum
 * rond des graduations. Les points sont triés par date ; un seul point se place au milieu.
 */
export function geometrieCourbe(
  points: readonly PointDate[],
  largeur = LARGEUR,
  hauteur = HAUTEUR,
): GeometrieCourbe {
  const tries = points
    .filter((p) => Number.isFinite(p.date.getTime()))
    .map((p) => ({ t: p.date.getTime(), v: valeurSure(p.valeur) }))
    .sort((a, b) => a.t - b.t);
  const valeurs = graduations(Math.max(0, ...tries.map((p) => p.v)));
  const textes = valeurs.map(formaterEurosAxe);
  const gauche = Math.ceil(Math.max(...textes.map((t) => largeurTexte(t)))) + 10;
  const droite = largeur - 10;
  const haut = 12;
  const base = hauteur - 30;
  const y = echelle([0, valeurs[valeurs.length - 1]], [base, haut]);
  const debut = tries[0]?.t ?? 0;
  const fin = tries[tries.length - 1]?.t ?? 0;
  const x = echelle([debut, fin], [gauche, droite]);

  const positions = tries.map((p) => ({ x: arrondir(x(p.t)), y: arrondir(y(p.v)) }));
  const ligne =
    positions.length < 2
      ? ''
      : positions.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');
  const aire =
    positions.length < 2
      ? ''
      : `${ligne} L${positions[positions.length - 1].x} ${base} L${positions[0].x} ${base} Z`;

  return {
    largeur,
    hauteur,
    gauche,
    droite,
    base,
    graduations: valeurs.map((valeur, i) => ({ valeur, texte: textes[i], y: arrondir(y(valeur)) })),
    mois: tries.length ? libellesMois(debut, fin, x, gauche, largeur) : [],
    ligne,
    aire,
    dernier: positions[positions.length - 1] ?? null,
  };
}

/**
 * Libellés de mois, au 1ᵉʳ de chaque mois compris entre `debut` et `fin`, éclaircis pour
 * ne pas se chevaucher. Sans 1ᵉʳ du mois dans l'intervalle, le mois du premier point.
 */
export function libellesMois(
  debut: number,
  fin: number,
  x: (t: number) => number,
  gauche: number,
  largeur: number,
): LibelleMois[] {
  const dates: Date[] = [];
  const premier = new Date(debut);
  let d = new Date(premier.getFullYear(), premier.getMonth(), 1);
  if (d.getTime() < debut) {
    d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  }
  while (d.getTime() <= fin) {
    dates.push(d);
    d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  }
  if (!dates.length) {
    dates.push(premier);
  }
  const place = Math.max(1, Math.floor((largeur - gauche) / 56));
  const tous = Math.ceil(dates.length / place);
  return dates
    .filter((_, i) => i % tous === 0)
    .map((date) => {
      const texte = mois.format(date);
      const demi = largeurTexte(texte) / 2;
      const t = date === premier ? debut : date.getTime();
      return { texte, x: arrondir(Math.min(Math.max(x(t), gauche + demi), largeur - demi)) };
    });
}

/** Une barre verticale placée. */
export interface BarreVerticalePlacee {
  libelle: string;
  texteValeur: string;
  enAvant: boolean;
  x: number;
  y: number;
  largeur: number;
  hauteur: number;
  /** Milieu de la barre, pour centrer la valeur au-dessus et la catégorie dessous. */
  centre: number;
}

export interface GeometrieBarresVerticales {
  largeur: number;
  hauteur: number;
  /** Ligne de base des barres. */
  base: number;
  barres: BarreVerticalePlacee[];
}

/**
 * Géométrie des barres verticales : une colonne par catégorie, la plus haute valeur
 * touchant le haut de la zone, la valeur écrite au-dessus de chaque barre.
 */
export function geometrieBarresVerticales(
  barres: readonly BarreVerticale[],
  format: Format,
  largeur = LARGEUR,
  hauteur = HAUTEUR,
): GeometrieBarresVerticales {
  const haut = TAILLE_TEXTE + 12;
  const base = hauteur - 30;
  const max = Math.max(0, ...barres.map((b) => valeurSure(b.valeur)));
  const colonne = largeur / Math.max(1, barres.length);
  const epaisseur = Math.min(72, colonne * 0.6);
  return {
    largeur,
    hauteur,
    base,
    barres: barres.map((b, i) => {
      const v = valeurSure(b.valeur);
      const h = max > 0 ? (v / max) * (base - haut) : 0;
      const centre = colonne * i + colonne / 2;
      return {
        libelle: tronquer(b.libelle, colonne - 4),
        texteValeur: format(v),
        enAvant: !!b.enAvant,
        x: arrondir(centre - epaisseur / 2),
        y: arrondir(base - h),
        largeur: arrondir(epaisseur),
        hauteur: arrondir(h),
        centre: arrondir(centre),
      };
    }),
  };
}

/** Une barre horizontale placée. */
export interface BarreHorizontalePlacee {
  libelle: string;
  texteValeur: string;
  couleur: string | null;
  /** Haut de la barre et milieu de la ligne (pour les textes). */
  y: number;
  milieu: number;
  largeur: number;
  /** Début du texte de la valeur, juste après la barre. */
  xValeur: number;
}

export interface GeometrieBarresHorizontales {
  largeur: number;
  hauteur: number;
  /** Début des barres, à droite de la colonne des libellés. */
  xBarres: number;
  epaisseur: number;
  barres: BarreHorizontalePlacee[];
}

/**
 * Géométrie des barres horizontales : libellé à gauche (raccourci au-delà de 40 % de la
 * largeur), barre proportionnelle à la plus grande valeur, valeur écrite à droite.
 */
export function geometrieBarresHorizontales(
  barres: readonly BarreHorizontale[],
  format: Format,
  largeur = LARGEUR,
): GeometrieBarresHorizontales {
  const textes = barres.map((b) => format(valeurSure(b.valeur)));
  const colonneLibelles = Math.min(
    largeur * 0.4,
    Math.max(0, ...barres.map((b) => largeurTexte(b.libelle))),
  );
  const xBarres = Math.ceil(colonneLibelles) + 10;
  const colonneValeurs = Math.ceil(Math.max(0, ...textes.map((t) => largeurTexte(t)))) + 8;
  const place = Math.max(0, largeur - xBarres - colonneValeurs);
  const max = Math.max(0, ...barres.map((b) => valeurSure(b.valeur)));
  const epaisseur = 20;
  return {
    largeur,
    hauteur: barres.length * HAUTEUR_LIGNE,
    xBarres,
    epaisseur,
    barres: barres.map((b, i) => {
      const v = valeurSure(b.valeur);
      // Une petite valeur reste visible : 2 unités au moins.
      const l = max > 0 && v > 0 ? Math.max(2, (v / max) * place) : 0;
      const milieu = HAUTEUR_LIGNE * i + HAUTEUR_LIGNE / 2;
      return {
        libelle: tronquer(b.libelle, colonneLibelles),
        texteValeur: textes[i],
        couleur: b.couleur ?? null,
        y: arrondir(milieu - epaisseur / 2),
        milieu: arrondir(milieu),
        largeur: arrondir(l),
        xValeur: arrondir(xBarres + l + 6),
      };
    }),
  };
}
