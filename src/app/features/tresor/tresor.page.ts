import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CalculTresorService } from './calcul/calcul-tresor.service';
import { EtatTresor } from './calcul/planification';
import { partTop10Vue, podiumVue, resumeVue } from './tresor-vue';

/**
 * Écran « Trésor » (E9-03, ADR 0047) : ce que vaut la collection active et ses cartes les
 * plus précieuses. Le calcul tourne dans un Web Worker (`CalculTresorService`, E9-02) ;
 * l'écran garde l'ancien résultat pendant un recalcul. Textes dans `tresor-vue.ts` ;
 * style global : layout `l-tresor` (ADR 0015).
 */
@Component({
  selector: 'app-tresor-page',
  imports: [RouterLink],
  templateUrl: './tresor.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TresorPage {
  private readonly calcul = inject(CalculTresorService);
  protected readonly collections = inject(CollectionActiveService);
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
  protected readonly partTop10 = computed(() => {
    const t = this.tresor();
    return t ? partTop10Vue(t) : null;
  });

  protected reessayer(): void {
    this.relance.update((n) => n + 1);
  }
}
