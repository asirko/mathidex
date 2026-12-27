import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';

import { garderDefilement } from '../../core/etat-ecrans.service';
import { CalculTresorService } from './calcul/calcul-tresor.service';
import { EtatTresor } from './calcul/planification';
import { partTop10Vue, top10Vue } from './tresor-vue';

/**
 * Page « Top 10 » (E9-07, ADR 0047), ouverte depuis « Voir le top 10 » du Trésor : les 10
 * lignes au prix unitaire le plus élevé. Elle suit le même calcul que le Trésor
 * (`CalculTresorService`, gardé par collection) : aucune lecture ni calcul de plus.
 * Style global : layout `l-tresor` (ADR 0015).
 */
@Component({
  selector: 'app-top-10-page',
  imports: [RouterLink],
  templateUrl: './top-10.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Top10Page {
  private readonly calcul = inject(CalculTresorService);
  private readonly relance = signal(0);

  protected readonly etat = toSignal(
    toObservable(this.relance).pipe(switchMap(() => this.calcul.suivre())),
    { initialValue: { statut: 'calcul', tresor: null } as EtatTresor },
  );

  protected readonly tresor = computed(() => this.etat().tresor);
  protected readonly lignes = computed(() => top10Vue(this.tresor()?.top10 ?? []));
  protected readonly part = computed(() => {
    const t = this.tresor();
    return t ? partTop10Vue(t) : null;
  });

  constructor() {
    garderDefilement(() => 'top-10', computed(() => this.tresor() !== null));
  }

  protected reessayer(): void {
    this.relance.update((n) => n + 1);
  }
}
