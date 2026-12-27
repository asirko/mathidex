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
import { defer, switchMap } from 'rxjs';

import { EtatEcransService, garderDefilement } from '../../core/etat-ecrans.service';
import { CollectionCard } from '../../data/cartes/collection-card.models';
import { CarteExistante, POKEDEX } from '../../data/pokedex/pokedex';
import { TitreEnteteService } from '../../layout/shell/titre-entete.service';
import { Etat, enEtat } from '../series/series-donnees';
import { FiltreCartes } from '../series/series-vue';
import { PokedexDonnees } from './pokedex-donnees';
import { cartesDuPokemon, chiffresPokemon, filtrerCartes, libelleNumero } from './pokedex-vue';

/**
 * Page d'un Pokémon (E12, ADR 0055) : chiffres clés, puis toutes ses cartes, celles de la
 * collection en couleur et les manquantes en gris. Toucher une carte possédée ouvre sa fiche.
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

  /** Cartes qui existent : chargées à part, la collection s'affiche sans les attendre. */
  private readonly etatExistantes = toSignal(
    toObservable(this.relance).pipe(
      switchMap(() => enEtat(defer(() => this.donnees.cartesExistantes()))),
    ),
    { initialValue: { statut: 'chargement' } as Etat<Map<number, CarteExistante[]>> },
  );
  protected readonly statutExistantes = computed(() => this.etatExistantes().statut);

  private readonly lignes = computed(() => {
    const etat = this.etat();
    const pokemon = this.pokemon();
    return etat.statut === 'pret' && pokemon ? (etat.valeur.get(pokemon.numero) ?? []) : [];
  });

  private readonly toutes = computed(() => {
    const etat = this.etatExistantes();
    const existantes = etat.statut === 'pret' ? etat.valeur.get(this.pokemon()?.numero ?? 0) : [];
    return cartesDuPokemon(this.lignes(), existantes ?? [], this.ordre() ?? new Map());
  });

  protected readonly libelleNumero = libelleNumero;
  protected readonly Math = Math;
  protected readonly chiffres = computed(() => chiffresPokemon(this.lignes(), this.toutes()));
  /** Portrait : la carte possédée de la série la plus récente, sinon aucune (« ? »). */
  protected readonly image = computed(
    () =>
      this.toutes()
        .filter((c) => c.quantite > 0 && c.image)
        .at(-1)?.image ?? null,
  );

  private readonly etats = inject(EtatEcransService);
  /** Un filtre par Pokémon, retrouvé au retour sur sa page (ADR 0050). */
  private readonly filtreGarde = computed(() =>
    this.etats.etat<FiltreCartes>(`pokedex.${this.numero()}.filtre`, 'toutes'),
  );
  protected readonly filtre = computed(() => this.filtreGarde()());
  protected readonly cartes = computed(() => filtrerCartes(this.toutes(), this.filtre()));

  protected readonly vide = computed(() => {
    if (this.cartes().length > 0) return null;
    if (this.statutExistantes() !== 'pret') return null;
    if (this.filtre() === 'manquantes' && this.toutes().length > 0) {
      return 'Il ne t’en manque aucune : bravo !';
    }
    return this.filtre() === 'possedees'
      ? 'Tu n’as pas encore de carte de ce Pokémon.'
      : 'Aucune carte connue pour ce Pokémon.';
  });

  constructor() {
    effect(() => this.titreEntete.set(this.pokemon()?.nom ?? null));
    garderDefilement(
      () => `pokedex.${this.numero()}`,
      // La liste complète attendue aussi : sinon la page est trop courte pour y revenir.
      computed(() => this.statut() === 'pret' && this.statutExistantes() !== 'chargement'),
    );
    inject(DestroyRef).onDestroy(() => this.titreEntete.set(null));
  }

  protected filtrerPar(filtre: FiltreCartes): void {
    this.filtreGarde().set(filtre);
  }

  protected reessayer(): void {
    this.relance.update((n) => n + 1);
  }
}
