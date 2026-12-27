/**
 * Calculs de l'écran Trésor (ADR 0047, E9-01), en une seule passe sur les lignes : totaux,
 * tops bornés, tranches de prix, répartitions, variations sur 7 et 30 jours et courbe
 * hebdomadaire. Fonction pure, sans `Date` ni objet Firestore : elle tourne telle quelle
 * dans un Web Worker (E9-02). Les sommes se font en centimes entiers.
 */

import { Variant } from '../../../data/cartes/collection-card.models';
import { EntreeTresor, LigneTresor } from './entree-tresor';
import { dernierIndiceAuPlus, prixALaDate } from './prix-a-une-date';
import { TopBorne } from './top-borne';

export const JOUR_MS = 24 * 60 * 60 * 1000;
export const SEMAINE_MS = 7 * JOUR_MS;

/** Points de la courbe au plus : un par semaine, sur 12 mois. */
export const POINTS_COURBE = 52;
/** Barres d'une répartition au plus, « Autres » compris. */
export const BARRES_MAX = 8;
export const TAILLE_PODIUM = 3;
export const TAILLE_TOP = 10;
/** Hausses et baisses gardées de chaque côté. */
export const TAILLE_MOUVEMENTS = 3;
/** Bornes basses des tranches de prix, en euros : < 1, 1 à 5, 5 à 20, ≥ 20. */
export const BORNES_TRANCHES = [0, 1, 5, 20] as const;

/** Ce qu'il faut pour afficher une ligne et ouvrir sa fiche. */
export interface IdentiteLigne {
  id: string;
  tcgdexId: string;
  nom: string;
  setId: string;
  localId: string;
  imageUrl: string;
  variant: Variant;
  quantite: number;
  /** Prix approximatif : estimation d'une Édition 1 sans prix vérifié (ADR 0053). */
  approximatif: boolean;
}

/** Une ligne des plus précieuses. */
export interface CarteTop extends IdentiteLigne {
  /** Prix unitaire affiché. */
  prixEur: number;
  /** Prix × quantité. */
  valeurEur: number;
}

/** Hausse ou baisse du prix unitaire d'une ligne sur une période. */
export interface Mouvement extends IdentiteLigne {
  prixDepartEur: number;
  prixEur: number;
  /** Prix actuel − prix de départ : positif pour une hausse. */
  ecartEur: number;
}

/** Évolution sur une période qui finit maintenant. */
export interface Variation {
  jours: number;
  /** Début de la période, en millisecondes. */
  depuis: number;
  /** Valeur reconstruite au début, des lignes qui existaient déjà. */
  valeurDepartEur: number;
  /** Valeur actuelle − valeur de départ, ajouts compris. */
  variationEur: number;
  /** Part de la variation due aux lignes ajoutées pendant la période (leur valeur actuelle). */
  dontAjoutsEur: number;
  /** Plus fortes hausses du prix unitaire, de la plus forte à la moins forte. */
  hausses: Mouvement[];
  /** Plus fortes baisses du prix unitaire, de la plus forte à la moins forte. */
  baisses: Mouvement[];
}

/** Exemplaires dont le prix unitaire est dans [deEur, aEur[ (`aEur` `null` : sans borne). */
export interface TranchePrix {
  deEur: number;
  aEur: number | null;
  exemplaires: number;
}

/** Une barre d'une répartition de la valeur. */
export interface Barre {
  /** Rareté, type, `setId` ou mois « AAAA-MM » ; `null` : non renseigné. */
  cle: string | null;
  valeurEur: number;
  exemplaires: number;
}

/** Valeur par rareté, type, série ou mois, en `BARRES_MAX` barres au plus. */
export interface Repartition {
  barres: Barre[];
  /** Le reste, regroupé ; `null` s'il n'y a pas plus de `BARRES_MAX` catégories. */
  autres: { valeurEur: number; exemplaires: number; categories: number } | null;
}

export interface PointCourbe {
  /** En millisecondes. */
  date: number;
  valeurEur: number;
}

/** Tous les agrégats de l'écran Trésor : petits, quelle que soit la collection. */
export interface Tresor {
  /** Somme des prix affichés × quantités. */
  valeurEur: number;
  lignes: number;
  exemplaires: number;
  /** Cartes différentes (`tcgdexId`). */
  cartes: number;
  /** Exemplaires sans prix : comptés dans les exemplaires, pas dans les statistiques de prix. */
  exemplairesSansPrix: number;
  /** Valeur ÷ exemplaires qui ont un prix ; `null` s'il n'y en a aucun. */
  prixMoyenEur: number | null;
  /** Les 3 lignes au prix unitaire le plus élevé. */
  podium: CarteTop[];
  /** Les 10 lignes au prix unitaire le plus élevé. */
  top10: CarteTop[];
  /** Valeur du top 10 ÷ valeur totale, entre 0 et 1 (0 pour une collection sans valeur). */
  partTop10: number;
  tranches: TranchePrix[];
  repartitions: {
    rarete: Repartition;
    type: Repartition;
    serie: Repartition;
    /** Les mois les plus récents, du plus ancien au plus récent ; les plus anciens dans « Autres ». */
    mois: Repartition;
  };
  variation7: Variation;
  variation30: Variation;
  /**
   * Valeur reconstruite, un point par semaine jusqu'à maintenant (dernier point = valeur
   * totale), sur 12 mois au plus et pas avant la première ligne ajoutée.
   */
  courbe: PointCourbe[];
}

const collateur = new Intl.Collator('fr');

/** Départage des égalités, indépendant de l'ordre des lignes : nom, puis id. */
function departager(a: LigneTresor, b: LigneTresor): number {
  return collateur.compare(a.nom, b.nom) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

function identite(l: LigneTresor): IdentiteLigne {
  return {
    id: l.id,
    tcgdexId: l.tcgdexId,
    nom: l.nom,
    setId: l.setId,
    localId: l.localId,
    imageUrl: l.imageUrl,
    variant: l.variant,
    quantite: l.quantite,
    approximatif: l.variant === 'firstEdition' && l.prixVerifie === null && l.prix !== null,
  };
}

const euros = (centimes: number): number => centimes / 100;

interface Cumul {
  valeur: number;
  exemplaires: number;
}

function cumuler(carte: Map<string | null, Cumul>, cle: string | null, valeur: number, n: number) {
  const cumul = carte.get(cle);
  if (cumul) {
    cumul.valeur += valeur;
    cumul.exemplaires += n;
  } else {
    carte.set(cle, { valeur, exemplaires: n });
  }
}

/** Clés `null` en dernier, les autres dans l'ordre du français. */
function comparerCles(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return collateur.compare(a, b);
}

/** Les catégories de plus forte valeur ; au-delà de `BARRES_MAX`, le reste dans « Autres ». */
export function repartirParValeur(cumuls: ReadonlyMap<string | null, Cumul>): Repartition {
  const tri = [...cumuls].sort(([ca, a], [cb, b]) => b.valeur - a.valeur || comparerCles(ca, cb));
  return grouper(tri);
}

/** Les mois les plus récents, du plus ancien au plus récent ; les plus anciens dans « Autres ». */
export function repartirParMois(cumuls: ReadonlyMap<string | null, Cumul>): Repartition {
  const recents = [...cumuls].sort(([a], [b]) => -comparerCles(a, b));
  const repartition = grouper(recents);
  repartition.barres.reverse();
  return repartition;
}

function grouper(tri: [string | null, Cumul][]): Repartition {
  const gardees = tri.length > BARRES_MAX ? tri.slice(0, BARRES_MAX - 1) : tri;
  const reste = tri.slice(gardees.length);
  const versBarre = ([cle, c]: [string | null, Cumul]): Barre => ({
    cle,
    valeurEur: euros(c.valeur),
    exemplaires: c.exemplaires,
  });
  return {
    barres: gardees.map(versBarre),
    autres:
      reste.length === 0
        ? null
        : {
            valeurEur: euros(reste.reduce((s, [, c]) => s + c.valeur, 0)),
            exemplaires: reste.reduce((s, [, c]) => s + c.exemplaires, 0),
            categories: reste.length,
          },
  };
}

/** Mois d'ajout « AAAA-MM », à l'heure de l'appareil. */
export function cleMois(ms: number): string {
  const date = new Date(ms);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** Années couvertes par la table de `cleMoisRapide`, avant celle de « maintenant ». */
const ANNEES_EN_TABLE = 10;

/**
 * `cleMois` sans créer de `Date` par ligne : dichotomie dans les débuts de mois des
 * dernières années, calculés une fois ; `cleMois` en dehors.
 */
export function cleMoisRapide(maintenant: number): (ms: number) => string {
  const annee = new Date(maintenant).getFullYear();
  const debuts: number[] = [];
  const cles: string[] = [];
  for (let a = annee - ANNEES_EN_TABLE; a <= annee + 1; a++) {
    for (let m = 0; m < 12; m++) {
      debuts.push(new Date(a, m, 1).getTime());
      cles.push(`${a}-${String(m + 1).padStart(2, '0')}`);
    }
  }
  const fin = new Date(annee + 2, 0, 1).getTime();
  return (ms) => {
    if (ms < debuts[0] || ms >= fin) return cleMois(ms);
    return cles[dernierIndiceAuPlus(debuts, ms)];
  };
}

/** Variation en cours de calcul pendant la passe. */
class SuiviVariation {
  valeurDepart = 0;
  ajouts = 0;
  readonly depuis: number;
  private readonly hausses = new TopBorne<CandidatMouvement>(
    TAILLE_MOUVEMENTS,
    (a, b) => b.ecart - a.ecart || departager(a.ligne, b.ligne),
  );
  private readonly baisses = new TopBorne<CandidatMouvement>(
    TAILLE_MOUVEMENTS,
    (a, b) => a.ecart - b.ecart || departager(a.ligne, b.ligne),
  );

  constructor(
    readonly jours: number,
    private readonly maintenant: number,
  ) {
    this.depuis = maintenant - jours * JOUR_MS;
  }

  ajouter(ligne: LigneTresor): void {
    const q = ligne.quantite;
    if (ligne.ajouteeLe > this.depuis) {
      if (ligne.prix !== null) this.ajouts += ligne.prix * q;
      return;
    }
    const depart = prixALaDate(ligne, this.depuis, this.maintenant);
    if (depart === null) return;
    this.valeurDepart += depart * q;
    if (ligne.prix === null || ligne.prix === depart) return;
    const candidat = { ligne, depart, ecart: ligne.prix - depart };
    (candidat.ecart > 0 ? this.hausses : this.baisses).ajouter(candidat);
  }

  resultat(valeurTotale: number): Variation {
    const versMouvement = ({ ligne, depart, ecart }: CandidatMouvement): Mouvement => ({
      ...identite(ligne),
      prixDepartEur: euros(depart),
      prixEur: euros(ligne.prix ?? 0),
      ecartEur: euros(ecart),
    });
    return {
      jours: this.jours,
      depuis: this.depuis,
      valeurDepartEur: euros(this.valeurDepart),
      variationEur: euros(valeurTotale - this.valeurDepart),
      dontAjoutsEur: euros(this.ajouts),
      hausses: this.hausses.liste().map(versMouvement),
      baisses: this.baisses.liste().map(versMouvement),
    };
  }
}

interface CandidatMouvement {
  ligne: LigneTresor;
  depart: number;
  ecart: number;
}

/**
 * Courbe par tableau de différences (ADR 0047) : chaque segment du prix d'une ligne ajoute
 * sa valeur au premier point qu'il couvre et la retire après le dernier ; un cumul final
 * donne les points. Coût proportionnel aux points d'historique, pas aux semaines.
 */
class SuiviCourbe {
  /** Date du premier point possible ; les points sont espacés d'une semaine. */
  private readonly debut: number;
  private readonly differences = new Float64Array(POINTS_COURBE + 1);
  private premierAjout = Infinity;

  constructor(private readonly maintenant: number) {
    this.debut = maintenant - (POINTS_COURBE - 1) * SEMAINE_MS;
  }

  /** Indice du premier point à l'instant `t` ou après, entre 0 et `POINTS_COURBE`. */
  private indice(t: number): number {
    const i = Math.ceil((t - this.debut) / SEMAINE_MS);
    return i < 0 ? 0 : i > POINTS_COURBE ? POINTS_COURBE : i;
  }

  ajouter(l: LigneTresor): void {
    if (l.ajouteeLe < this.premierAjout) this.premierAjout = l.ajouteeLe;
    let de = this.indice(l.ajouteeLe);
    if (de >= POINTS_COURBE) return;
    const q = l.quantite;
    const dates = l.datesHistorique;
    // Le prix vérifié efface l'historique à partir de sa date ; « maintenant », le prix affiché.
    const { prixVerifie, verifieLe } = l;
    const verifie = prixVerifie !== null && verifieLe !== null && verifieLe < this.maintenant;
    const finHistorique = verifie ? verifieLe : this.maintenant;
    let courant = dates.length === 0 ? l.estimation : l.prixHistorique[0];

    const changer = (t: number, prix: number | null): void => {
      const a = this.indice(t);
      if (a > de) {
        if (courant !== null) {
          this.differences[de] += courant * q;
          this.differences[a] -= courant * q;
        }
        de = a;
      }
      courant = prix;
    };

    // Les points d'historique au plus tard au premier point couvert ne font que fixer le prix
    // de départ : on saute au dernier d'entre eux par dichotomie.
    const dernierAvant = dernierIndiceAuPlus(dates, this.debut + de * SEMAINE_MS);
    if (dernierAvant >= 0 && dates[dernierAvant] < finHistorique) {
      courant = l.prixHistorique[dernierAvant];
    }
    for (
      let i = Math.max(1, dernierAvant + 1);
      i < dates.length && dates[i] < finHistorique && de < POINTS_COURBE;
      i++
    ) {
      changer(dates[i], l.prixHistorique[i]);
    }
    if (verifie) changer(verifieLe, prixVerifie);
    changer(this.maintenant, l.prix);
    if (courant !== null && de < POINTS_COURBE) {
      this.differences[de] += courant * q;
      this.differences[POINTS_COURBE] -= courant * q;
    }
  }

  resultat(): PointCourbe[] {
    const points: PointCourbe[] = [];
    let valeur = 0;
    for (let i = 0; i < POINTS_COURBE; i++) {
      valeur += this.differences[i];
      const date = this.debut + i * SEMAINE_MS;
      if (date >= this.premierAjout || i === POINTS_COURBE - 1) {
        points.push({ date, valeurEur: euros(Math.round(valeur)) });
      }
    }
    return this.premierAjout === Infinity ? [] : points;
  }
}

/** Tous les agrégats du Trésor, en une seule passe sur les lignes. */
export function calculerTresor(entree: EntreeTresor): Tresor {
  const { maintenant, lignes } = entree;
  let valeur = 0;
  let exemplaires = 0;
  let exemplairesAvecPrix = 0;
  const tcgdexIds = new Set<string>();
  const tranches = BORNES_TRANCHES.map(() => 0);
  const bornesCentimes = BORNES_TRANCHES.map((b) => b * 100);
  const parRarete = new Map<string | null, Cumul>();
  const parType = new Map<string | null, Cumul>();
  const parSerie = new Map<string | null, Cumul>();
  const parMois = new Map<string | null, Cumul>();
  const top = new TopBorne<LigneTresor>(
    TAILLE_TOP,
    (a, b) => (b.prix ?? 0) - (a.prix ?? 0) || departager(a, b),
  );
  const variation7 = new SuiviVariation(7, maintenant);
  const variation30 = new SuiviVariation(30, maintenant);
  const courbe = new SuiviCourbe(maintenant);
  const moisDe = cleMoisRapide(maintenant);

  for (const ligne of lignes) {
    const q = ligne.quantite;
    exemplaires += q;
    tcgdexIds.add(ligne.tcgdexId);
    variation7.ajouter(ligne);
    variation30.ajouter(ligne);
    courbe.ajouter(ligne);
    const prix = ligne.prix;
    if (prix === null) continue;

    const valeurLigne = prix * q;
    valeur += valeurLigne;
    exemplairesAvecPrix += q;
    let tranche = bornesCentimes.length - 1;
    while (prix < bornesCentimes[tranche]) tranche--;
    tranches[tranche] += q;
    cumuler(parRarete, ligne.rarete, valeurLigne, q);
    cumuler(parType, ligne.type, valeurLigne, q);
    cumuler(parSerie, ligne.setId, valeurLigne, q);
    cumuler(parMois, moisDe(ligne.ajouteeLe), valeurLigne, q);
    top.ajouter(ligne);
  }

  const top10 = top.liste().map((l): CarteTop => ({
    ...identite(l),
    prixEur: euros(l.prix ?? 0),
    valeurEur: euros((l.prix ?? 0) * l.quantite),
  }));
  const valeurTop10 = top.liste().reduce((s, l) => s + (l.prix ?? 0) * l.quantite, 0);

  return {
    valeurEur: euros(valeur),
    lignes: lignes.length,
    exemplaires,
    cartes: tcgdexIds.size,
    exemplairesSansPrix: exemplaires - exemplairesAvecPrix,
    prixMoyenEur: exemplairesAvecPrix === 0 ? null : Math.round(valeur / exemplairesAvecPrix) / 100,
    podium: top10.slice(0, TAILLE_PODIUM),
    top10,
    partTop10: valeur === 0 ? 0 : valeurTop10 / valeur,
    tranches: BORNES_TRANCHES.map((deEur, i) => ({
      deEur,
      aEur: BORNES_TRANCHES[i + 1] ?? null,
      exemplaires: tranches[i],
    })),
    repartitions: {
      rarete: repartirParValeur(parRarete),
      type: repartirParValeur(parType),
      serie: repartirParValeur(parSerie),
      mois: repartirParMois(parMois),
    },
    variation7: variation7.resultat(valeur),
    variation30: variation30.resultat(valeur),
    courbe: courbe.resultat(),
  };
}
