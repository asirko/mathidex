import { CollectionCard, EstimatedPrice, PricePoint } from '../cartes/collection-card.models';
import type { ChampsTcgdex } from '../cartes/collection-repository';
import { estImageAnglaise } from '../tcgdex/tcgdex-assets';
import { ajouterAuHistorique, changementNotable } from './historique-prix';
import type { LectureTcgdex } from './prix-estime.service';

/**
 * Décisions du rafraîchissement des prix estimés (E8-03, ADR 0025). Fonctions pures : les
 * lectures et écritures sont dans `RafraichissementPrixService`.
 */

/** Champs écrits par le rafraîchissement d'une carte. */
export interface MajPrix {
  estimatedPrice: EstimatedPrice | null;
  priceHistory: PricePoint[];
}

/**
 * Lignes regroupées par version (`tcgdexId` + `variant`), dans l'ordre de leur première
 * apparition : la fiche TCGdex d'une version n'est lue qu'une fois (ADR 0048).
 */
export function parVersion(cartes: readonly CollectionCard[]): CollectionCard[][] {
  const groupes = new Map<string, CollectionCard[]>();
  for (const carte of cartes) {
    const cle = `${carte.tcgdexId}_${carte.variant}`;
    const groupe = groupes.get(cle);
    if (groupe) groupe.push(carte);
    else groupes.set(cle, [carte]);
  }
  return [...groupes.values()];
}

/** En dessous de ce prix affiché, une version n'est relue qu'une fois par semaine (ADR 0048). */
export const PRIX_RELU_CHAQUE_JOUR = 1;

/** Hachage FNV-1a 32 bits : répartit les versions sur les jours de la semaine. */
function hachage(texte: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Numéro du jour du calendrier local, de 0 à 6, qui change à minuit. */
export function jourDeRotation(date: Date): number {
  const jours = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
  );
  return jours % 7;
}

/**
 * Faut-il relire cette version aujourd'hui (ADR 0048) ? Oui si une de ses lignes est
 * incomplète, sans détails (ADR 0034), sans image ou sans prix (ADR 0056), ou affiche au
 * moins `PRIX_RELU_CHAQUE_JOUR` (le prix vérifié primant sur l'estimation). Sinon, à moins
 * de 1 €, une fois par semaine, le jour donné par le hachage de `<tcgdexId>_<variant>`.
 */
export function versionARelire(lignes: readonly CollectionCard[], maintenant: Date): boolean {
  const chereOuIncomplete = lignes.some((l) => {
    const prix = l.verifiedPrice?.eur ?? l.estimatedPrice?.eur ?? null;
    return !l.details || l.imageUrl.trim() === '' || prix === null || prix >= PRIX_RELU_CHAQUE_JOUR;
  });
  if (chereOuIncomplete) return true;
  const [{ tcgdexId, variant }] = lignes;
  return hachage(`${tcgdexId}_${variant}`) % 7 === jourDeRotation(maintenant);
}

/** Vrai si les deux dates tombent le même jour du calendrier local de la tablette. */
export function memeJour(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Faut-il lancer un rafraîchissement de la collection ? Oui si aucun n'a abouti
 * aujourd'hui (`dernier` : date du dernier passage complet, retenue sur cet appareil ou
 * notée dans la collection par un autre, ou `null`).
 */
export function passageDu(dernier: Date | null, maintenant: Date): boolean {
  return dernier === null || Number.isNaN(dernier.getTime()) || !memeJour(dernier, maintenant);
}

/**
 * Champs à écrire après la lecture de la fiche TCGdex, ou `null` s'il n'y a rien à
 * écrire : le prix s'il a changé (voir `majPrix`), les détails s'ils manquaient et que
 * TCGdex les donne. Un `details` déjà là n'est jamais réécrit (ADR 0034). L'image, si la
 * ligne n'en avait pas, ou si une française remplace enfin l'anglaise (ADR 0054).
 */
export function majCarte(carte: CollectionCard, lecture: LectureTcgdex): ChampsTcgdex | null {
  const champs: ChampsTcgdex = {};
  const prix = majPrix(carte, lecture.estimation);
  if (prix) Object.assign(champs, prix);
  if (!carte.details && lecture.details) champs.details = lecture.details;
  if (lecture.image && imageAReprendre(carte.imageUrl, lecture.image)) {
    champs.imageUrl = lecture.image;
  }
  return Object.keys(champs).length === 0 ? null : champs;
}

function imageAReprendre(actuelle: string, lue: string): boolean {
  return actuelle.trim() === '' || (estImageAnglaise(actuelle) && !estImageAnglaise(lue));
}

/**
 * Champs à écrire après une nouvelle lecture du prix, ou `null` s'il n'y a rien à écrire
 * (ADR 0048) : pas de prix ni avant ni maintenant, ou un prix qui ne s'écarte pas
 * notablement de l'estimation actuelle (5 % et 0,10 €, `changementNotable`).
 *
 * - L'estimation est remplacée par la nouvelle, y compris par `null` si Cardmarket n'a
 *   plus de prix : pas d'estimation périmée affichée comme actuelle (ADR 0022). Sa date
 *   `fetchedAt` est donc celle du relevé qui a fixé ce prix.
 * - L'historique reçoit le nouveau prix selon la même règle (ADR 0004, E8-02) ; une carte
 *   sans historique y reçoit son premier point. Il n'est jamais vidé.
 */
export function majPrix(carte: CollectionCard, nouveau: EstimatedPrice | null): MajPrix | null {
  const actuel = carte.estimatedPrice;
  if (nouveau === null) {
    return actuel === null ? null : { estimatedPrice: null, priceHistory: [...carte.priceHistory] };
  }
  if (actuel && carte.priceHistory.length > 0 && !changementNotable(actuel.eur, nouveau.eur)) {
    return null;
  }
  return {
    estimatedPrice: nouveau,
    priceHistory: ajouterAuHistorique(carte.priceHistory, nouveau.eur, nouveau.fetchedAt),
  };
}
