import { versDate } from './collection-card.models';
import type { ChangementCarte } from './collection-repository';

/**
 * Marge retirée du repère avant de demander les lignes changées (ADR 0049, A.3) : une
 * écriture horodatée par le serveur juste avant le repère, mais reçue après, n'est pas
 * perdue. Une ligne reçue deux fois est simplement réappliquée.
 */
export const MARGE_REPERE_MS = 5 * 60 * 1000;

/**
 * Au-delà, l'appareil relit toute la collection (ADR 0049, A.3) : une ligne supprimée est
 * effacée 30 jours après sa suppression (E11-08), un appareil absent plus longtemps
 * pourrait ne jamais voir sa marque de suppression.
 */
export const VALIDITE_SYNCHRO_MS = 30 * 24 * 3600 * 1000;

const PREFIXE = 'mathidex.synchroCartes.';

/** État de la synchronisation d'une collection sur cet appareil. */
export interface EtatSynchro {
  /** Plus grand `updatedAt` reçu (heure du serveur, en ms) ; 0 si aucune ligne n'en porte. */
  repere: number;
  /** Dernière lecture confirmée par le serveur (heure de l'appareil, en ms). */
  synchroLe: number;
}

/** Clé de l'état de synchronisation d'une collection, sur cet appareil. */
export function cleSynchro(collectionId: string): string {
  return PREFIXE + collectionId;
}

/**
 * État utilisable pour une lecture par différence, ou `null` : jamais synchronisée sur cet
 * appareil, état illisible, ou dernière synchronisation de plus de `VALIDITE_SYNCHRO_MS`.
 */
export function lireSynchro(collectionId: string, maintenant: number): EtatSynchro | null {
  try {
    const { repere, synchroLe } = JSON.parse(
      localStorage.getItem(cleSynchro(collectionId)) ?? '{}',
    );
    if (typeof repere !== 'number' || typeof synchroLe !== 'number') return null;
    if (repere < 0 || maintenant - synchroLe > VALIDITE_SYNCHRO_MS) return null;
    return { repere, synchroLe };
  } catch {
    return null;
  }
}

/** Retient l'état de synchronisation d'une collection. */
export function ecrireSynchro(collectionId: string, etat: EtatSynchro): void {
  try {
    localStorage.setItem(cleSynchro(collectionId), JSON.stringify(etat));
  } catch {
    // Stockage indisponible : la prochaine ouverture relira toute la collection.
  }
}

/** Oublie toutes les synchronisations : à faire quand le cache local est vidé (ADR 0038). */
export function oublierSynchros(): void {
  try {
    const cles = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
    for (const cle of cles) if (cle?.startsWith(PREFIXE)) localStorage.removeItem(cle);
  } catch {
    // Stockage indisponible : rien n'a pu y être retenu.
  }
}

/** Champ date d'un document brut, en ms ; `null` s'il manque ou n'est pas encore fixé. */
function millis(donnees: unknown, champ: string): number | null {
  if (typeof donnees !== 'object' || donnees === null) return null;
  return versDate((donnees as Record<string, unknown>)[champ])?.getTime() ?? null;
}

/**
 * Lignes reçues par une écoute, venues du cache local puis des seules lignes changées
 * (ADR 0049, A.3) : leur ordre, des plus récentes aux plus anciennes (`addedAt`), et le
 * plus grand `updatedAt` reçu, le prochain repère.
 */
export class SuiviLignes {
  private readonly ajouts = new Map<string, number>();
  private plusRecent = 0;
  private ordre: string[] | null = [];

  /** Plus grand `updatedAt` reçu, en ms ; 0 si aucune ligne n'en porte. */
  get repere(): number {
    return this.plusRecent;
  }

  appliquer(changements: readonly ChangementCarte[]): void {
    for (const c of changements) {
      if (c.type === 'retrait') {
        if (this.ajouts.delete(c.id)) this.ordre = null;
        continue;
      }
      const ajout = millis(c.donnees, 'addedAt') ?? 0;
      if (this.ajouts.get(c.id) !== ajout) {
        this.ajouts.set(c.id, ajout);
        this.ordre = null;
      }
      const maj = millis(c.donnees, 'updatedAt');
      if (maj !== null && maj > this.plusRecent) this.plusRecent = maj;
    }
  }

  /** Ids des lignes, des plus récentes aux plus anciennes (à égalité, par id). */
  ids(): readonly string[] {
    this.ordre ??= [...this.ajouts.entries()]
      .sort(([idA, a], [idB, b]) => b - a || (idA < idB ? -1 : idA > idB ? 1 : 0))
      .map(([id]) => id);
    return this.ordre;
  }
}
