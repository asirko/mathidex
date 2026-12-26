/**
 * Quand recalculer le Trésor (ADR 0047, « Performances ») : la première liste de cartes
 * tout de suite, les suivantes après une pause (le passage quotidien des prix modifie
 * beaucoup de cartes d'affilée), et seul le dernier calcul lancé compte. Un résultat est
 * gardé par collection : la même liste ne se recalcule pas, et une nouvelle liste montre
 * l'ancien résultat le temps du calcul.
 */

import { Observable, catchError, debounce, map, of, startWith, switchMap, tap, timer } from 'rxjs';

import { CollectionCard } from '../../../data/cartes/collection-card.models';
import { Tresor } from '../calculs/calcul-tresor';

/** Pause après une nouvelle liste avant de relancer le calcul (ms). */
export const PAUSE_RECALCUL_MS = 500;

/** Les cartes d'une collection, telles que l'écoute Firestore les donne. */
export interface ListeCartes {
  collectionId: string;
  cartes: readonly CollectionCard[];
}

/** Ce que rend un calcul. */
export interface ResultatCalcul {
  tresor: Tresor;
  /** Durée du calcul lui-même (ms), hors conversion et transfert. */
  ms: number;
}

/**
 * État affiché. Pendant un calcul et après une erreur, `tresor` est le dernier résultat
 * connu pour la collection (ou `null`), pour ne pas vider l'écran.
 */
export type EtatTresor =
  | { statut: 'calcul'; tresor: Tresor | null }
  | ({ statut: 'pret' } & ResultatCalcul)
  | { statut: 'erreur'; tresor: Tresor | null };

interface EntreeCache extends ResultatCalcul {
  cartes: readonly CollectionCard[];
}

/** Dernier résultat de chaque collection, avec la liste qui l'a donné. */
export class CacheTresor {
  private readonly entrees = new Map<string, EntreeCache>();

  lire(collectionId: string): EntreeCache | undefined {
    return this.entrees.get(collectionId);
  }

  ecrire(collectionId: string, entree: EntreeCache): void {
    this.entrees.set(collectionId, entree);
  }

  vider(): void {
    this.entrees.clear();
  }
}

/**
 * États successifs du Trésor pour un flux de listes de cartes. `calculer` fait le calcul
 * d'une liste (dans le worker en vrai) ; se désabonner de lui abandonne son résultat.
 */
export function planifierCalculs(
  listes: Observable<ListeCartes>,
  calculer: (liste: ListeCartes) => Observable<ResultatCalcul>,
  cache: CacheTresor,
  pause = PAUSE_RECALCUL_MS,
): Observable<EtatTresor> {
  return listes.pipe(
    map((liste, rang) => ({ liste, rang })),
    debounce(({ rang }) => (rang === 0 ? of(0) : timer(pause))),
    switchMap(({ liste }): Observable<EtatTresor> => {
      const garde = cache.lire(liste.collectionId);
      if (garde?.cartes === liste.cartes) {
        return of({ statut: 'pret', tresor: garde.tresor, ms: garde.ms });
      }
      const precedent = garde?.tresor ?? null;
      return calculer(liste).pipe(
        tap((r) => cache.ecrire(liste.collectionId, { ...r, cartes: liste.cartes })),
        map((r): EtatTresor => ({ statut: 'pret', ...r })),
        startWith<EtatTresor>({ statut: 'calcul', tresor: precedent }),
        catchError(() => of<EtatTresor>({ statut: 'erreur', tresor: precedent })),
      );
    }),
  );
}
