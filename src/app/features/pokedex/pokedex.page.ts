import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { EtatEcransService } from '../../core/etat-ecrans.service';
import { CollectionCard } from '../../data/cartes/collection-card.models';
import { DefilementVirtuel } from '../collection/grille-virtuelle';
import { progression } from '../series/series-vue';
import { Etat, enEtat } from '../series/series-donnees';
import { PokedexDonnees } from './pokedex-donnees';
import {
  FILTRES_POKEDEX,
  FiltrePokedex,
  casesPokedex,
  filtrerCases,
  libelleNumero,
} from './pokedex-vue';

/**
 * Écran Pokédex (E12, ADR 0051) : tous les Pokémon dans l'ordre national. Un Pokémon
 * possédé montre une de ses cartes et ses séries ; les autres, un « ? ». Calculs dans
 * `pokedex-vue.ts` ; style global : layout `l-pokedex` (ADR 0015).
 */
@Component({
  selector: 'app-pokedex-page',
  imports: [RouterLink],
  templateUrl: './pokedex.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PokedexPage {
  private readonly donnees = inject(PokedexDonnees);
  private readonly collections = inject(CollectionActiveService);
  private readonly injector = inject(Injector);

  private readonly boiteGrille = viewChild<ElementRef<HTMLElement>>('boiteGrille');
  private readonly outils = viewChild<ElementRef<HTMLElement>>('outils');

  protected readonly filtres = FILTRES_POKEDEX;
  /** Retrouvé au retour sur la page (ADR 0050). */
  protected readonly filtre = inject(EtatEcransService).etat<FiltrePokedex>(
    'pokedex.filtre',
    'tous',
  );
  protected readonly libelleNumero = libelleNumero;
  private readonly relance = signal(0);

  private readonly etat = toSignal(
    toObservable(this.relance).pipe(switchMap(() => enEtat(this.donnees.parNumero$))),
    { initialValue: { statut: 'chargement' } as Etat<Map<number, CollectionCard[]>> },
  );
  private readonly series = toSignal(this.donnees.series$(), { initialValue: null });

  protected readonly statut = computed(() => this.etat().statut);

  private readonly toutes = computed(() => {
    const etat = this.etat();
    return etat.statut === 'pret' ? casesPokedex(etat.valeur, this.series()) : [];
  });

  protected readonly progression = computed(() =>
    progression(this.toutes().filter((c) => c.possede).length, this.toutes().length),
  );

  protected readonly libellesFiltre = computed((): Record<FiltrePokedex, string> => ({
    tous: 'Tous',
    possedes: "Ceux que j'ai",
    manquants: `Il me manque (${this.progression().manquantes})`,
  }));

  protected readonly cases = computed(() => filtrerCases(this.toutes(), this.filtre()));

  /** Seules les rangées proches de l'écran sont dessinées, comme dans Collection (E10-07). */
  protected readonly defilement = new DefilementVirtuel(
    this.boiteGrille,
    computed(() => this.cases().length),
    computed(() => {
      const collection = this.collections.active()?.id;
      return collection ? `pokedex/${collection}/${this.filtre()}` : null;
    }),
  );

  protected readonly casesVisibles = computed(() => {
    const { debut, fin } = this.defilement.tranche();
    return this.cases()
      .slice(debut, fin)
      .map((c, i) => ({ ...c, rang: debut + i + 1 }));
  });

  /** Change de filtre et reprend la liste à son début si on y avait défilé. */
  protected filtrer(filtre: FiltrePokedex): void {
    if (filtre === this.filtre()) return;
    const descendu = this.defilement.descendu();
    this.filtre.set(filtre);
    if (!descendu) return;
    afterNextRender(
      () => this.defilement.revenirAuDebut(this.outils()?.nativeElement.offsetHeight ?? 0),
      { injector: this.injector },
    );
  }

  protected reessayer(): void {
    this.relance.update((n) => n + 1);
  }
}
