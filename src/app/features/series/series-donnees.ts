import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, startWith } from 'rxjs';

import { CollectionCard } from '../../data/cartes/collection-card.models';
import { CollectionRepository } from '../../data/cartes/collection-repository';
import { TcgdexService } from '../../data/tcgdex/tcgdex.service';
import { TcgdexSet } from '../../data/tcgdex/tcgdex.models';
import { BlocSource, FiltreSeries, SERIE_POCKET, blocsDesExtensions } from './series-vue';

/** Chargement en cours, échec, ou valeur prête. */
export type Etat<T> = { statut: 'chargement' } | { statut: 'erreur' } | { statut: 'pret'; valeur: T };

/** Observable → états `chargement`, puis `pret` à chaque valeur, ou `erreur`. */
export function enEtat<T>(source: Observable<T>): Observable<Etat<T>> {
  return source.pipe(
    map((valeur): Etat<T> => ({ statut: 'pret', valeur })),
    catchError(() => of<Etat<T>>({ statut: 'erreur' })),
    startWith<Etat<T>>({ statut: 'chargement' }),
  );
}

/**
 * Données TCGdex de la vue séries (E6-07). Tout passe par `TcgdexService` et son cache
 * IndexedDB (ADR 0007) : une extension ou un bloc déjà vus ne coûtent aucun appel réseau.
 */
@Injectable({ providedIn: 'root' })
export class SeriesDonnees {
  private readonly tcgdex = inject(TcgdexService);
  private readonly repository = inject(CollectionRepository);

  /** Cartes de la collection active, en direct. */
  readonly cartes$: Observable<CollectionCard[]> = this.repository.cartes$;

  /**
   * Blocs à afficher, du plus ancien au plus récent. « Commencées » : seulement les
   * extensions possédées (un appel par extension, à la première visite) ; « Toutes » : la
   * liste de chaque bloc (un appel par bloc), demandée seulement si l'enfant la choisit.
   */
  async blocs(filtre: FiltreSeries, extensions: readonly string[]): Promise<BlocSource[]> {
    const series = (await this.tcgdex.getSeries()).filter((s) => s.id !== SERIE_POCKET);
    if (filtre === 'commencees') {
      const sets = await Promise.all(extensions.map((id) => this.tcgdex.getSet(id)));
      return blocsDesExtensions(
        series,
        sets.filter((s): s is TcgdexSet => s !== undefined),
      );
    }
    const blocs = await Promise.all(series.map((s) => this.tcgdex.getSerie(s.id)));
    return series.map((s, i) => ({ id: s.id, nom: s.name, extensions: blocs[i]?.sets ?? [] }));
  }

  /** Une extension et la liste de ses cartes ; `undefined` si TCGdex ne la connaît pas. */
  extension(id: string): Promise<TcgdexSet | undefined> {
    return this.tcgdex.getSet(id);
  }
}
