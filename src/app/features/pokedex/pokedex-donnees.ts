import { Injectable, inject } from '@angular/core';
import { Observable, catchError, from, map, of } from 'rxjs';

import { CollectionCard } from '../../data/cartes/collection-card.models';
import { CollectionRepository } from '../../data/cartes/collection-repository';
import { CarteExistante, existantesParPokemon, parPokemon } from '../../data/pokedex/pokedex';
import { TcgdexService } from '../../data/tcgdex/tcgdex.service';
import { setIdOf } from '../scan/matching/card-index';
import { SERIE_POCKET } from '../series/series-vue';
import { OrdreSeries, ordreDesSeries } from './pokedex-vue';

/** Données des deux pages du Pokédex. */
@Injectable({ providedIn: 'root' })
export class PokedexDonnees {
  private readonly repository = inject(CollectionRepository);
  private readonly tcgdex = inject(TcgdexService);

  private existantes: Promise<Map<number, CarteExistante[]>> | null = null;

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

  /**
   * Toutes les cartes qui existent, par numéro de Pokémon (ADR 0055) : tirées une fois par
   * session de l'index des cartes, déjà en cache pour le scan (ADR 0018).
   */
  cartesExistantes(): Promise<Map<number, CarteExistante[]>> {
    this.existantes ??= Promise.all([
      this.tcgdex.getCardIndex(),
      this.tcgdex.getTrainerIds(),
      this.tcgdex.getSerieSets(SERIE_POCKET),
    ])
      .then(([cartes, dresseurs, pocket]) =>
        existantesParPokemon(
          cartes.map((c) => ({ ...c, setId: setIdOf(c) })),
          dresseurs,
          pocket.map((s) => s.id),
        ),
      )
      .catch((erreur: unknown) => {
        this.existantes = null;
        throw erreur;
      });
    return this.existantes;
  }
}
