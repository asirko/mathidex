/**
 * Textes et vignettes de l'écran Trésor (ADR 0047, E9-03, E9-06, E9-07), tirés du résultat du calcul.
 * Fonctions pures : l'écran ne fait que les afficher.
 */

import { LIBELLES_VARIANT } from '../../data/cartes/collection-card.models';
import { cardImageUrl } from '../../data/tcgdex/tcgdex-assets';
import { compter, formaterEuros, formaterPrix } from '../collection/collection-vue';
import { CarteTop, Mouvement, Tresor, Variation } from './calculs/calcul-tresor';

/** Sens d'une variation : couleur et flèche, jamais la couleur seule. */
export type Sens = 'hausse' | 'baisse' | 'stable';

export interface ResumeVue {
  valeur: string;
  /** « +18,40 € ce mois-ci » ; `null` tant que rien ne bouge depuis 30 jours. */
  variation: { texte: string; sens: Sens } | null;
  /** Cartes différentes : « 186 », « 1 234 ». */
  cartes: string;
  /** « 214 exemplaires » */
  exemplaires: string;
  /** « 1,60 € », ou `null` sans aucun prix. */
  prixMoyen: string | null;
  /** « 4 exemplaires sans prix » ; `null` s'il n'y en a pas. */
  sansPrix: string | null;
}

/** Écart en euros avec son signe : « +18,40 € », « −0,90 € » (vrai signe moins). */
export function euroSigne(eur: number): string {
  const montant = formaterEuros(Math.abs(eur));
  if (Math.round(eur * 100) === 0) return montant;
  return `${eur > 0 ? '+' : '−'}${montant}`;
}

/** Sens d'un écart, au centime près. */
export function sens(eur: number): Sens {
  const centimes = Math.round(eur * 100);
  return centimes > 0 ? 'hausse' : centimes < 0 ? 'baisse' : 'stable';
}

export function resumeVue(t: Tresor): ResumeVue {
  const v = t.variation30.variationEur;
  return {
    valeur: formaterEuros(t.valeurEur),
    variation: sens(v) === 'stable' ? null : { texte: `${euroSigne(v)} ce mois-ci`, sens: sens(v) },
    cartes: t.cartes.toLocaleString('fr-FR'),
    exemplaires: compter(t.exemplaires, 'exemplaire'),
    prixMoyen: t.prixMoyenEur === null ? null : formaterEuros(t.prixMoyenEur),
    sansPrix:
      t.exemplairesSansPrix > 0
        ? `${compter(t.exemplairesSansPrix, 'exemplaire')} sans prix`
        : null,
  };
}

/** Une carte du podium, prête à afficher. */
export interface MarcheVue {
  rang: number;
  /** Fiche de la carte : `/collection/<tcgdexId>`. */
  lien: string[];
  nom: string;
  image: string | null;
  prix: string;
  /** « Reverse », « Holo »… ; `null` pour la version normale. */
  variante: string | null;
  /** Libellé lu par un lecteur d'écran. */
  libelle: string;
}

export function podiumVue(podium: readonly CarteTop[]): MarcheVue[] {
  return podium.map((c, i) => {
    const variante = c.variant === 'normal' ? null : LIBELLES_VARIANT[c.variant];
    const prix = formaterPrix(c.prixEur, c.approximatif);
    return {
      rang: i + 1,
      lien: ['/collection', c.tcgdexId],
      nom: c.nom,
      image: cardImageUrl(c.imageUrl, 'low') ?? null,
      prix,
      variante,
      libelle: `${i + 1}${i === 0 ? 're' : 'e'} : ${c.nom}${variante ? ` ${variante}` : ''}, ${prix}`,
    };
  });
}

/** Une ligne de la page « Top 10 » : le podium, plus la quantité et la valeur. */
export interface LigneTopVue extends MarcheVue {
  /** « ×3 » ; `null` pour un seul exemplaire. */
  quantite: string | null;
  /** « 12,00 € en tout » ; `null` pour un seul exemplaire. */
  valeur: string | null;
}

/** Les 10 lignes les plus précieuses, dans l'ordre du calcul. */
export function top10Vue(top: readonly CarteTop[]): LigneTopVue[] {
  return podiumVue(top).map((m, i) => {
    const c = top[i];
    if (c.quantite <= 1) return { ...m, quantite: null, valeur: null };
    const valeur = `${formaterPrix(c.valeurEur, c.approximatif)} en tout`;
    return {
      ...m,
      quantite: `×${c.quantite}`,
      valeur,
      libelle: `${m.libelle} l'une, ${c.quantite} exemplaires, ${valeur}`,
    };
  });
}

export interface PartTop10Vue {
  /** Pourcentage arrondi, de 0 à 100. */
  pourcentage: number;
  texte: string;
}

/**
 * « Tes 10 meilleures cartes font 68 % du trésor » ; `null` quand la phrase ne dirait rien
 * (trésor nul, ou 10 lignes au plus : elles font forcément tout).
 */
export function partTop10Vue(t: Tresor): PartTop10Vue | null {
  if (t.valeurEur <= 0 || t.lignes <= t.top10.length) return null;
  const pourcentage = Math.round(t.partTop10 * 100);
  return {
    pourcentage,
    texte: `Tes ${t.top10.length} meilleures cartes font ${pourcentage} % du trésor`,
  };
}

/** Une ligne de « Ce qui bouge cette semaine », prête à afficher. */
export interface MouvementVue {
  /** Identifiant de la ligne, pour le suivi de la liste. */
  id: string;
  /** Fiche de la carte : `/collection/<tcgdexId>`. */
  lien: string[];
  nom: string;
  /** « Reverse », « Holo »… ; `null` pour la version normale. */
  variante: string | null;
  image: string | null;
  /** Prix actuel d'un exemplaire. */
  prix: string;
  /** « +2,10 € », « −0,90 € ». */
  ecart: string;
  sens: Exclude<Sens, 'stable'>;
  /** Libellé lu par un lecteur d'écran : le sens dit en mots, pas seulement par la couleur. */
  libelle: string;
}

export interface CeQuiBougeVue {
  hausses: MouvementVue[];
  baisses: MouvementVue[];
}

function mouvementVue(m: Mouvement): MouvementVue | null {
  const s = sens(m.ecartEur);
  if (s === 'stable') return null;
  const variante = m.variant === 'normal' ? null : LIBELLES_VARIANT[m.variant];
  const prix = formaterPrix(m.prixEur, m.approximatif);
  const ecart = euroSigne(m.ecartEur);
  const verbe = s === 'hausse' ? 'monte' : 'baisse';
  return {
    id: m.id,
    lien: ['/collection', m.tcgdexId],
    nom: m.nom,
    variante,
    image: cardImageUrl(m.imageUrl, 'low') ?? null,
    prix,
    ecart,
    sens: s,
    libelle: `${m.nom}${variante ? ` ${variante}` : ''} ${verbe} de ${formaterEuros(Math.abs(m.ecartEur))}, ${prix} maintenant`,
  };
}

/**
 * Les plus fortes hausses et baisses du prix d'un exemplaire sur la période (7 jours) ;
 * `null` quand aucun prix n'a bougé, au centime près.
 */
export function ceQuiBougeVue(v: Pick<Variation, 'hausses' | 'baisses'>): CeQuiBougeVue | null {
  const garder = (ms: readonly Mouvement[]) =>
    ms.map(mouvementVue).filter((m): m is MouvementVue => m !== null);
  const hausses = garder(v.hausses);
  const baisses = garder(v.baisses);
  return hausses.length || baisses.length ? { hausses, baisses } : null;
}
