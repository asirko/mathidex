import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';

import { garderDefilement } from '../../core/etat-ecrans.service';
import { CollectionCard } from '../../data/cartes/collection-card.models';
import { POKEDEX } from '../../data/pokedex/pokedex';
import { TitreEnteteService } from '../../layout/shell/titre-entete.service';
import { compter } from '../collection/collection-vue';
import { Etat, enEtat } from '../series/series-donnees';
import { PokedexDonnees } from './pokedex-donnees';
import { libelleNumero, seriesDuPokemon } from './pokedex-vue';

/**
 * Page d'un Pokémon (E12, ADR 0051) : toutes ses cartes de la collection, rangées par
 * série, avec leurs versions. Toucher une carte ouvre sa fiche.
 */
@Component({
  selector: 'app-pokemon-page',
  imports: [RouterLink],
  templateUrl: './pokemon.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PokemonPage {
  private readonly donnees = inject(PokedexDonnees);
  private readonly titreEntete = inject(TitreEnteteService).titre;

  /** Numéro du Pokédex national, depuis l'URL `/pokedex/:numero`. */
  readonly numero = input.required<string>();

  private readonly relance = signal(0);
  private readonly etat = toSignal(
    toObservable(this.relance).pipe(switchMap(() => enEtat(this.donnees.parNumero$))),
    { initialValue: { statut: 'chargement' } as Etat<Map<number, CollectionCard[]>> },
  );
  private readonly ordre = toSignal(this.donnees.series$(), { initialValue: null });

  protected readonly pokemon = computed(() =>
    POKEDEX.find((p) => String(p.numero) === this.numero()),
  );
  protected readonly statut = computed(() => {
    if (!this.pokemon()) return 'inconnu';
    const { statut } = this.etat();
    return statut === 'pret' && !this.ordre() ? 'chargement' : statut;
  });

  protected readonly series = computed(() => {
    const etat = this.etat();
    const ordre = this.ordre();
    const pokemon = this.pokemon();
    if (etat.statut !== 'pret' || !ordre || !pokemon) return [];
    return seriesDuPokemon(etat.valeur.get(pokemon.numero) ?? [], ordre);
  });

  /** « n° 0025 · 3 cartes différentes dans 2 séries ». */
  protected readonly resume = computed(() => {
    const cartes = this.series().reduce((n, s) => n + s.cartes.length, 0);
    const numero = libelleNumero(this.pokemon()?.numero ?? 0);
    if (cartes === 0) return numero;
    const differentes = compter(cartes, 'carte différente', 'cartes différentes');
    return `${numero} · ${differentes} dans ${compter(this.series().length, 'série')}`;
  });

  constructor() {
    effect(() => this.titreEntete.set(this.pokemon()?.nom ?? null));
    garderDefilement(
      () => `pokedex.${this.numero()}`,
      computed(() => this.statut() === 'pret'),
    );
    inject(DestroyRef).onDestroy(() => this.titreEntete.set(null));
  }

  protected reessayer(): void {
    this.relance.update((n) => n + 1);
  }
}
