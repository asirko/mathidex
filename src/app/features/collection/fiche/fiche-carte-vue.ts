/**
 * Calculs de la fiche carte (E6-05, E6-08, E6-11) : textes, rang de prix, historique,
 * versions proposées. Fonctions pures.
 */

import { parAnciennete } from '../../../data/cartes/collection-repository';
import {
  CollectionCard,
  LIBELLES_VARIANT,
  VARIANTS,
  Variant,
  VerifiedPrice,
} from '../../../data/cartes/collection-card.models';
import { TcgdexVariants } from '../../../data/tcgdex/tcgdex.models';
import { PointDate } from '../../tresor/graphiques/graphiques-geometrie';
import {
  GroupeCarte,
  estApproximatif,
  formaterEuros,
  formaterPrix,
  prixAffiche,
  urlVignette,
  valeurTotale,
} from '../collection-vue';

const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

/**
 * Date à la française, sans l'année si c'est celle de `maintenant` : « 1er décembre »,
 * « 15 décembre 2025 ». Jour du calendrier local de la tablette.
 */
export function formaterDate(date: Date, maintenant: Date): string {
  const jour = date.getDate() === 1 ? '1er' : String(date.getDate());
  const texte = `${jour} ${MOIS[date.getMonth()]}`;
  return date.getFullYear() === maintenant.getFullYear() ? texte : `${texte} ${date.getFullYear()}`;
}

/** Date complète : « 15 décembre 2026 ». */
export function formaterDateLongue(date: Date): string {
  const jour = date.getDate() === 1 ? '1er' : String(date.getDate());
  return `${jour} ${MOIS[date.getMonth()]} ${date.getFullYear()}`;
}

/** Bloc « Elle vaut » : montant affiché et d'où il vient. */
export interface PrixFiche {
  /** Montant unitaire formaté, ou `null` sans prix connu. */
  montant: string | null;
  source: string;
}

/** Le prix vérifié prime sur l'estimation (comme sur la page collection). */
export function prixFiche(carte: CollectionCard, maintenant: Date): PrixFiche {
  if (carte.verifiedPrice) {
    return {
      montant: formaterEuros(carte.verifiedPrice.eur),
      source: `Prix vérifié le ${formaterDate(carte.verifiedPrice.verifiedAt, maintenant)}`,
    };
  }
  if (carte.estimatedPrice && estApproximatif(carte)) {
    return {
      montant: formaterPrix(carte.estimatedPrice.eur, true),
      source:
        'Prix approximatif d’une Édition 1, calculé avec les prix américains. ' +
        `Inchangé depuis le ${formaterDate(carte.estimatedPrice.fetchedAt, maintenant)}`,
    };
  }
  if (carte.estimatedPrice) {
    return {
      montant: formaterEuros(carte.estimatedPrice.eur),
      source: `Prix moyen sur Cardmarket, inchangé depuis le ${formaterDate(carte.estimatedPrice.fetchedAt, maintenant)}`,
    };
  }
  return { montant: null, source: 'Cardmarket n’a pas encore de prix pour cette carte.' };
}

/**
 * Bloc « Elle vaut » d'une carte et de toutes ses versions (ADR 0032) : le prix unitaire
 * pour un seul exemplaire, sinon la valeur de tous les exemplaires.
 */
export function valeurFiche(carte: GroupeCarte, maintenant: Date): PrixFiche {
  if (carte.quantite === 1) return prixFiche(carte.versions[0], maintenant);
  const avecPrix = carte.versions.filter((v) => prixAffiche(v) !== null);
  if (avecPrix.length === 0) {
    return { montant: null, source: 'Cardmarket n’a pas encore de prix pour cette carte.' };
  }
  const exemplaires = `Pour tes ${carte.quantite} exemplaires`;
  return {
    montant: formaterPrix(valeurTotale(carte.versions), carte.versions.some(estApproximatif)),
    source:
      avecPrix.length < carte.versions.length
        ? `${exemplaires}, sans les versions au prix inconnu`
        : exemplaires,
  };
}

/** Prix unitaire d'une version, sur sa ligne : « 12,50 € l'une », « Prix inconnu ». */
export function prixVersion(carte: CollectionCard): string {
  const prix = prixAffiche(carte);
  return prix === null ? 'Prix inconnu' : `${formaterPrix(prix, estApproximatif(carte))} l’une`;
}

/**
 * Prix tapé par l'enfant (E8-04), en euros arrondis au centime : « 12 », « 12,5 »,
 * « 12.50 € », « 1 250 ». `null` si ce n'est pas un prix positif d'au plus deux décimales,
 * ou s'il dépasse `max`.
 */
export function lirePrixSaisi(texte: string, max: number): number | null {
  const nettoye = texte.replace(/[\s\u00a0\u202f€]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(nettoye)) return null;
  const eur = Math.round(Number(nettoye) * 100) / 100;
  return eur > 0 && eur <= max ? eur : null;
}

/** Valeur de départ de la saisie : le prix vérifié de la ligne (« 12,50 »), sinon vide. */
export function saisieInitiale(carte: Pick<CollectionCard, 'verifiedPrice'>): string {
  return carte.verifiedPrice ? carte.verifiedPrice.eur.toFixed(2).replace('.', ',') : '';
}

/**
 * Bouton qui retire le prix vérifié : « Reprendre le prix de Cardmarket (0,11 €) », ou
 * « Reprendre le prix approximatif (≈ 124,11 €) » pour une Édition 1 (ADR 0053).
 */
export function texteRepriseCardmarket(
  carte: Pick<CollectionCard, 'estimatedPrice' | 'variant'>,
): string {
  if (carte.variant === 'firstEdition' && carte.estimatedPrice) {
    return `Reprendre le prix approximatif (${formaterPrix(carte.estimatedPrice.eur, true)})`;
  }
  const prix = carte.estimatedPrice ? formaterEuros(carte.estimatedPrice.eur) : 'inconnu';
  return `Reprendre le prix de Cardmarket (${prix})`;
}

/**
 * Page Cardmarket des exemplaires français en Édition 1 d'une carte (ADR 0053), pour
 * regarder le vrai prix avant de le saisir ; `null` sans le numéro de produit Cardmarket.
 */
export function lienCardmarketEdition1(idProduct: number | undefined): string | null {
  if (idProduct === undefined) return null;
  const parametres = new URLSearchParams({
    idProduct: String(idProduct),
    language: '2',
    isFirstEd: 'Y',
  });
  return `https://www.cardmarket.com/fr/Pokemon/Products?${parametres}`;
}

/** Écart, rapporté au prix vérifié, à partir duquel l'estimation alerte (E8-07, ADR 0046). */
export const ECART_RELATIF_ALERTE = 0.5;
/** Écart minimal en euros : pas d'alerte pour quelques centimes. */
export const ECART_EUROS_ALERTE = 2;

/** Estimation Cardmarket loin du prix vérifié d'une ligne. */
export interface EcartPrix {
  sens: 'plus' | 'moins';
  estimation: number;
  verifie: number;
}

/**
 * Écart entre l'estimation et le prix vérifié d'une ligne : alerte quand l'écart atteint à
 * la fois 50 % du prix vérifié et 2 €, dans un sens ou dans l'autre. `null` sans l'un des
 * deux prix, sous l'un des seuils, ou pour une Édition 1 : son estimation est trop
 * approximative pour mettre en doute un prix vérifié (ADR 0053). Calcul au centime, pour qu'un écart pile au seuil
 * alerte malgré les arrondis des nombres à virgule.
 */
export function ecartPrix(
  carte: Pick<CollectionCard, 'estimatedPrice' | 'verifiedPrice' | 'variant'>,
): EcartPrix | null {
  if (carte.variant === 'firstEdition') return null;
  if (!carte.estimatedPrice || !carte.verifiedPrice) return null;
  const estimation = carte.estimatedPrice.eur;
  const verifie = carte.verifiedPrice.eur;
  const ecartCentimes = Math.round(Math.abs(estimation - verifie) * 100);
  const seuilRelatif = Math.round(verifie * ECART_RELATIF_ALERTE * 100);
  if (ecartCentimes < seuilRelatif || ecartCentimes < ECART_EUROS_ALERTE * 100) return null;
  return { sens: estimation > verifie ? 'plus' : 'moins', estimation, verifie };
}

/**
 * Message sous le tableau : « Holo (Quasi neuve) : Cardmarket l'estime à 16,00 €, bien
 * plus que ton prix (10,00 €). Regarde s'il a changé. »
 */
export function texteEcartPrix(ligne: string, ecart: EcartPrix): string {
  return (
    `${ligne} : Cardmarket l’estime à ${formaterEuros(ecart.estimation)}, ` +
    `bien ${ecart.sens} que ton prix (${formaterEuros(ecart.verifie)}). Regarde s’il a changé.`
  );
}

/** Ligne de l'historique des prix. */
export interface LignePrix {
  date: string;
  montant: string;
}

/** Nombre de changements de prix montrés sur la fiche. */
export const LIGNES_HISTORIQUE = 5;

/** Derniers changements de prix, du plus récent au plus ancien. */
export function historiqueFiche(carte: CollectionCard, maintenant: Date): LignePrix[] {
  return carte.priceHistory
    .slice(-LIGNES_HISTORIQUE)
    .reverse()
    .map((p) => ({ date: formaterDate(p.date, maintenant), montant: formaterEuros(p.eur) }));
}

/**
 * Rang de la carte parmi les cartes de la collection qui ont un prix, au prix unitaire de
 * leur version la plus chère (comme le tri de la collection) : 1 pour la plus chère, à
 * égalité avec celles du même prix. `null` sans prix.
 */
export function rangPrix(
  carte: GroupeCarte,
  lignes: readonly CollectionCard[],
  plafond = Number.POSITIVE_INFINITY,
): number | null {
  const prix = carte.prixMax;
  if (prix === null) return null;
  // Une carte est plus chère si l'une de ses lignes l'est : pas besoin de tout regrouper
  // (ADR 0048). Au-delà de `plafond` cartes plus chères, le rang exact n'importe plus.
  const plusCheres = new Set<string>();
  for (const ligne of lignes) {
    if (ligne.tcgdexId === carte.id || plusCheres.has(ligne.tcgdexId)) continue;
    const p = prixAffiche(ligne);
    if (p !== null && p > prix) {
      plusCheres.add(ligne.tcgdexId);
      if (plusCheres.size >= plafond) break;
    }
  }
  return plusCheres.size + 1;
}

/** Au-delà de ce rang, la fiche ne dit rien. */
export const RANG_MAX = 10;

/** « la plus chère », « la 2e plus chère » ; `null` au-delà du top 10 ou sans rang. */
export function texteRang(rang: number | null): string | null {
  if (rang === null || rang > RANG_MAX) return null;
  return rang === 1 ? 'la plus chère' : `la ${rang}e plus chère`;
}

/**
 * Versions proposées pour une ligne (ADR 0036) : celles que TCGdex connaît pour la carte
 * (toutes quand TCGdex n'est pas disponible), plus la version actuelle de la ligne même si
 * TCGdex ne la connaît pas. Déjà possédées comprises : les doublons sont permis. Dans
 * l'ordre de `VARIANTS`.
 */
export function versionsProposees(
  tcgdex: TcgdexVariants | undefined,
  actuelle?: Variant,
): Variant[] {
  return VARIANTS.filter((v) => !tcgdex || tcgdex[v] || v === actuelle);
}

/** Historique des prix d'une version, montré une fois pour toutes ses lignes. */
export interface HistoriqueVersion {
  variant: Variant;
  libelle: string;
  lignes: LignePrix[];
  /** Tout l'historique, pour la courbe (E9-09). */
  courbe: PointDate[];
}

/**
 * Points de la courbe de prix d'une ligne (E9-09, ADR 0047) : tout `priceHistory` (50 points
 * au plus), dans l'ordre du temps, prolongé jusqu'à `maintenant` au dernier prix connu : le
 * prix ne change qu'aux relevés, la courbe finit donc aujourd'hui.
 */
export function courbePrix(carte: CollectionCard, maintenant: Date): PointDate[] {
  const points = carte.priceHistory
    .map((p) => ({ date: p.date, valeur: p.eur }))
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const dernier = points.at(-1);
  if (dernier && dernier.date.getTime() < maintenant.getTime()) {
    points.push({ date: maintenant, valeur: dernier.valeur });
  }
  return points;
}

/**
 * Historiques à montrer (ADR 0036) : un par version, celui de sa ligne la plus ancienne
 * (les lignes d'une version ont le même), seulement si le prix a changé. Dans l'ordre de
 * `VARIANTS`.
 */
export function historiquesParVersion(
  lignes: readonly CollectionCard[],
  maintenant: Date,
): HistoriqueVersion[] {
  const anciennes = parAnciennete(lignes);
  return VARIANTS.flatMap((variant) => {
    const ligne = anciennes.find((l) => l.variant === variant);
    const historique = ligne ? historiqueFiche(ligne, maintenant) : [];
    return ligne && historique.length > 1
      ? [
          {
            variant,
            libelle: LIBELLES_VARIANT[variant],
            lignes: historique,
            courbe: courbePrix(ligne, maintenant),
          },
        ]
      : [];
  });
}

/**
 * `tcgdexId` de la carte d'une URL `/collection/:id` : l'id lui-même, ou celui d'un ancien
 * lien vers une version (`<tcgdexId>_<variant>`, ADR 0023).
 */
export function tcgdexIdDeLUrl(id: string): string {
  for (const v of VARIANTS) {
    if (id.endsWith(`_${v}`) && id.length > v.length + 1) return id.slice(0, -(v.length + 1));
  }
  return id;
}

/** Textes de la confirmation de suppression, pour un enfant. */
export interface TexteConfirmation {
  titre: string;
  texte: string;
  confirmer: string;
  annuler: string;
}

/**
 * Confirmation avant de retirer une ligne. `seule` : c'est la dernière ligne de la carte,
 * qui quitte alors la collection.
 */
export function texteSuppression(
  carte: Pick<CollectionCard, 'name' | 'quantity' | 'variant'>,
  seule: boolean,
): TexteConfirmation {
  const exemplaires =
    carte.quantity > 1
      ? `Tes ${carte.quantity} exemplaires disparaîtront de ta collection.`
      : 'Elle disparaîtra de ta collection.';
  return {
    titre: seule
      ? `Retirer ${carte.name} ?`
      : `Retirer ${carte.name} en ${LIBELLES_VARIANT[carte.variant]} ?`,
    texte: `${exemplaires} Les cartes en papier, elles, ne bougent pas !`,
    confirmer: 'Oui, la retirer',
    annuler: 'Non, la garder',
  };
}

/** Un prix vérifié devient « ancien » au-delà de ce nombre de mois de calendrier (E8-06). */
export const MOIS_AVANT_ANCIEN = 3;

/** Badge « vérifié » d'une ligne : orange s'il est ancien, date dans sa bulle (ADR 0044). */
export interface BadgePrix {
  ancien: boolean;
  /** Texte de la bulle : « Prix vérifié le 3 mars 2026. » (+ conseil s'il est ancien). */
  bulle: string;
}

/**
 * Le prix vérifié le `jour` J est ancien à partir du lendemain de J + 3 mois de calendrier
 * (vérifié le 10 mars → orange dès le 11 juin). Un 31 sans équivalent devient le dernier
 * jour du mois (30 novembre → 28 ou 29 février). Jours du calendrier local.
 */
export function prixVerifieAncien(verifieLe: Date, maintenant: Date): boolean {
  const mois = verifieLe.getMonth() + MOIS_AVANT_ANCIEN;
  const dernierJour = new Date(verifieLe.getFullYear(), mois + 1, 0).getDate();
  const limite = new Date(
    verifieLe.getFullYear(),
    mois,
    Math.min(verifieLe.getDate(), dernierJour),
  );
  const aujourdHui = new Date(
    maintenant.getFullYear(),
    maintenant.getMonth(),
    maintenant.getDate(),
  );
  return aujourdHui > limite;
}

export function badgePrix(prix: VerifiedPrice, maintenant: Date): BadgePrix {
  const ancien = prixVerifieAncien(prix.verifiedAt, maintenant);
  const date = `Prix vérifié le ${formaterDateLongue(prix.verifiedAt)}.`;
  return {
    ancien,
    bulle: ancien
      ? `${date} Il a plus de ${MOIS_AVANT_ANCIEN} mois : regarde s’il a changé.`
      : date,
  };
}

/** Image de la fiche, en grande taille (600 × 825 px) ; `null` si la carte n'en a pas. */
export function urlImageFiche(imageUrl: string): string | null {
  return urlVignette(imageUrl)?.replace(/\/low\.(webp|png|jpg)$/, '/high.$1') ?? null;
}

/**
 * Numéro imprimé : « n° 199/165 » pour un numéro en chiffres quand le nombre officiel de
 * cartes de l'extension est connu, sinon « n° TG05 ».
 */
export function numeroImprime(localId: string, officiel: number | undefined): string {
  return officiel && /^\d+$/.test(localId) ? `n° ${localId}/${officiel}` : `n° ${localId}`;
}
