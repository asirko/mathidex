import { Injectable, inject } from '@angular/core';
import { Observable, catchError, from, map, of } from 'rxjs';

import { CollectionCard } from '../../data/cartes/collection-card.models';
import { CollectionRepository } from '../../data/cartes/collection-repository';
import { parPokemon } from '../../data/pokedex/pokedex';
import { TcgdexService } from '../../data/tcgdex/tcgdex.service';
import { OrdreSeries, ordreDesSeries } from './pokedex-vue';

/** Données des deux pages du Pokédex. */
@Injectable({ providedIn: 'root' })
export class PokedexDonnees {
  private readonly repository = inject(CollectionRepository);
  private readonly tcgdex = inject(TcgdexService);

  /** Lignes de la collection active par numéro de Pokémon, en direct. */
  readonly parNumero$: Observable<Map<number, CollectionCard[]>> = this.repository.cartes$.pipe(
    map(parPokemon),
  );

  /**
   * Noms et ordre des séries, servis par le cache TCGdex (ADR 0007). Sans réseau ni cache,
   * les séries gardent leur id : l'écran reste utilisable.
   */
  series$(): Observable<OrdreSeries> {
    return from(this.tcgdex.getSets()).pipe(
      catchError(() => of([])),
      map(ordreDesSeries),
    );
  }
}
