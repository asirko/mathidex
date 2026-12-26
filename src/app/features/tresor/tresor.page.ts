import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { from, switchMap } from 'rxjs';

import { TcgdexService } from '../../data/tcgdex/tcgdex.service';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CalculTresorService } from './calcul/calcul-tresor.service';
import { EtatTresor } from './calcul/planification';
import { BarresHorizontalesComponent } from './graphiques/barres-horizontales.component';
import { BarresVerticalesComponent } from './graphiques/barres-verticales.component';
import { CourbeComponent } from './graphiques/courbe.component';
import { formaterNombre } from './graphiques/graphiques-libelles';
import {
  COURBE_TROP_COURTE,
  DECOUPAGES,
  decoupageDepuis,
  Decoupage,
  LIBELLES_DECOUPAGE,
  courbeVue,
  repartitionVue,
  titreRepartition,
  tranchesVue,
} from './graphiques-vue';
import { ceQuiBougeVue, partTop10Vue, podiumVue, resumeVue } from './tresor-vue';

/**
 * Écran « Trésor » (E9-03, ADR 0047) : ce que vaut la collection active et ses cartes les
 * plus précieuses, puis ses graphiques (E9-05). Le calcul tourne dans un Web Worker (`CalculTresorService`, E9-02) ;
 * l'écran garde l'ancien résultat pendant un recalcul. Textes dans `tresor-vue.ts` ;
 * style global : layout `l-tresor` (ADR 0015).
 */
@Component({
  selector: 'app-tresor-page',
  imports: [RouterLink, CourbeComponent, BarresVerticalesComponent, BarresHorizontalesComponent],
  templateUrl: './tresor.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TresorPage {
  private readonly calcul = inject(CalculTresorService);
  protected readonly collections = inject(CollectionActiveService);
  private readonly tcgdex = inject(TcgdexService);
  private readonly relance = signal(0);

  protected readonly etat = toSignal(
    toObservable(this.relance).pipe(switchMap(() => this.calcul.suivre())),
    { initialValue: { statut: 'calcul', tresor: null } as EtatTresor },
  );

  protected readonly tresor = computed(() => this.etat().tresor);
  protected readonly resume = computed(() => {
    const t = this.tresor();
    return t ? resumeVue(t) : null;
  });
  protected readonly podium = computed(() => podiumVue(this.tresor()?.podium ?? []));
  protected readonly ceQuiBouge = computed(() => {
    const t = this.tresor();
    return t ? ceQuiBougeVue(t.variation7) : null;
  });
  /** « Voir le top 10 » : seulement s'il montre plus que le podium. */
  protected readonly voirTop10 = computed(
    () => (this.tresor()?.top10.length ?? 0) > (this.tresor()?.podium.length ?? 0),
  );
  protected readonly partTop10 = computed(() => {
    const t = this.tresor();
    return t ? partTop10Vue(t) : null;
  });

  /** Noms des séries, pour « Valeur par série » : cache TCGdex, l'identifiant à défaut. */
  private readonly nomsSeries = toSignal(
    from(
      this.tcgdex
        .getSets()
        .then((sets) => new Map(sets.map(({ id, name }) => [id, name])))
        .catch(() => new Map<string, string>()),
    ),
    { initialValue: new Map<string, string>() },
  );

  protected readonly decoupages = DECOUPAGES;
  protected readonly libellesDecoupage = LIBELLES_DECOUPAGE;
  protected readonly courbeTropCourte = COURBE_TROP_COURTE;
  protected readonly formaterNombre = formaterNombre;
  /** `?par=serie` (raccourci de la fiche d'une série, E9-08) : puce choisie à l'arrivée. */
  readonly par = input<string>();
  protected readonly decoupage = linkedSignal<Decoupage>(
    () => decoupageDepuis(this.par()) ?? 'rarete',
  );
  private readonly valeurPar = viewChild<ElementRef<HTMLElement>>('valeurPar');
  private readonly injector = inject(Injector);

  protected readonly courbe = computed(() => {
    const t = this.tresor();
    return t ? courbeVue(t) : null;
  });
  protected readonly tranches = computed(() => {
    const t = this.tresor();
    return t ? tranchesVue(t) : null;
  });
  protected readonly titreRepartition = computed(() => titreRepartition(this.decoupage()));
  protected readonly repartition = computed(() => {
    const t = this.tresor();
    const d = this.decoupage();
    return t ? repartitionVue(d, t.repartitions[d], this.nomsSeries()) : [];
  });

  constructor() {
    // Arrivé par un raccourci : une fois le graphique affiché, on défile jusqu'à lui.
    let defile = false;
    effect(() => {
      const section = this.valeurPar();
      if (defile || !section || !decoupageDepuis(this.par())) return;
      defile = true;
      afterNextRender(() => section.nativeElement.scrollIntoView?.({ block: 'start' }), {
        injector: this.injector,
      });
    });
  }

  protected choisir(d: Decoupage): void {
    this.decoupage.set(d);
  }

  protected reessayer(): void {
    this.relance.update((n) => n + 1);
  }
}
