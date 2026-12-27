import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { combineLatest, from, of, switchMap } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { EtatEcransService, garderDefilement } from '../../core/etat-ecrans.service';
import { CollectionCard } from '../../data/cartes/collection-card.models';
import { formaterEuros } from '../collection/collection-vue';
import { Etat, SeriesDonnees, enEtat } from './series-donnees';
import {
  BlocSource,
  FILTRES_SERIES,
  FiltreSeries,
  LIBELLES_FILTRE_SERIES,
  extensionsPossedees,
  lignesProgression,
  parExtension,
  vueBlocs,
} from './series-vue';

/**
 * Vue « séries » (E6-07, maquette D-02 `series.html`) : la progression de la collection
 * active par bloc et par extension. Calculs dans `series-vue.ts` ; style global : layout
 * `l-series`, modules `serie`, `barre`, `puce` (ADR 0015).
 */
@Component({
  selector: 'app-series-page',
  imports: [RouterLink],
  templateUrl: './series.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeriesPage {
  private readonly donnees = inject(SeriesDonnees);
  protected readonly collections = inject(CollectionActiveService);

  protected readonly filtres = FILTRES_SERIES;
  protected readonly libellesFiltre = LIBELLES_FILTRE_SERIES;
  /** Retrouvé au retour sur la page (ADR 0050). */
  protected readonly filtre = inject(EtatEcransService).etat<FiltreSeries>(
    'series.filtre',
    'commencees',
  );
  private readonly relance = signal(0);

  private readonly etatCartes = toSignal(
    toObservable(this.relance).pipe(switchMap(() => enEtat(this.donnees.cartes$))),
    { initialValue: { statut: 'chargement' } as Etat<CollectionCard[]> },
  );

  private readonly cartes = computed(() => {
    const etat = this.etatCartes();
    return etat.statut === 'pret' ? etat.valeur : [];
  });

  /** Extensions possédées : TCGdex n'est rappelé que si cette liste change. */
  private readonly extensions = computed(
    () => extensionsPossedees(this.cartes()).sort(),
    { equal: (a, b) => a.join() === b.join() },
  );

  private readonly etatBlocs = toSignal(
    combineLatest([
      toObservable(this.filtre),
      toObservable(this.extensions),
      toObservable(this.relance),
    ]).pipe(
      switchMap(([filtre, extensions]) =>
        filtre === 'commencees' && extensions.length === 0
          ? of<Etat<BlocSource[]>>({ statut: 'pret', valeur: [] })
          : enEtat(from(this.donnees.blocs(filtre, extensions))),
      ),
    ),
    { initialValue: { statut: 'chargement' } as Etat<BlocSource[]> },
  );

  protected readonly statut = computed(() => {
    const cartes = this.etatCartes().statut;
    if (cartes !== 'pret') return cartes;
    return this.etatBlocs().statut;
  });

  protected readonly sansCarte = computed(
    () => this.etatCartes().statut === 'pret' && this.cartes().length === 0,
  );

  /** Lignes rangées par extension, une fois par liste : changer de filtre ne les relit pas. */
  private readonly lignesParExtension = computed(() => parExtension(this.cartes()));

  protected readonly blocs = computed(() => {
    const etat = this.etatBlocs();
    if (etat.statut !== 'pret') return [];
    return vueBlocs(etat.valeur, this.lignesParExtension(), this.filtre()).map((bloc) => ({
      ...bloc,
      extensions: bloc.extensions.map((e) => ({
        ...e,
        lignes: lignesProgression(e.progression, e.speciales),
        valeur: e.valeurEur > 0 ? formaterEuros(e.valeurEur) : null,
      })),
    }));
  });

  constructor() {
    garderDefilement(() => 'series', computed(() => this.statut() === 'pret'));
  }

  protected reessayer(): void {
    this.relance.update((n) => n + 1);
  }
}
