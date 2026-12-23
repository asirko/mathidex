import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { combineLatest, from, switchMap } from 'rxjs';

import { CollectionCard } from '../../data/cartes/collection-card.models';
import { TcgdexSet } from '../../data/tcgdex/tcgdex.models';
import { compter, formaterEuros } from '../collection/collection-vue';
import { Etat, SeriesDonnees, enEtat } from './series-donnees';
import { FiltreCartes, detailExtension, filtrerEmplacements } from './series-vue';

/**
 * Détail d'une extension (E6-07, maquette D-02 `serie.html`) : progression, valeur, et la
 * grille de ses cartes, les manquantes en pointillés ; puis les cartes spéciales possédées.
 */
@Component({
  selector: 'app-serie-page',
  imports: [RouterLink, NgTemplateOutlet],
  templateUrl: './serie.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeriePage {
  private readonly donnees = inject(SeriesDonnees);

  /** Id TCGdex de l'extension, depuis l'URL `/series/:id`. */
  readonly id = input.required<string>();

  protected readonly filtre = signal<FiltreCartes>('toutes');
  private readonly relance = signal(0);

  private readonly etatCartes = toSignal(
    toObservable(this.relance).pipe(switchMap(() => enEtat(this.donnees.cartes$))),
    { initialValue: { statut: 'chargement' } as Etat<CollectionCard[]> },
  );

  private readonly etatExtension = toSignal(
    combineLatest([toObservable(this.id), toObservable(this.relance)]).pipe(
      switchMap(([id]) => enEtat(from(this.donnees.extension(id)))),
    ),
    { initialValue: { statut: 'chargement' } as Etat<TcgdexSet | undefined> },
  );

  protected readonly statut = computed(() => {
    const extension = this.etatExtension();
    const cartes = this.etatCartes().statut;
    if (extension.statut === 'erreur' || cartes === 'erreur') return 'erreur';
    if (extension.statut === 'chargement' || cartes === 'chargement') return 'chargement';
    return extension.valeur ? 'pret' : 'inconnue';
  });

  protected readonly extension = computed(() => {
    const etat = this.etatExtension();
    return etat.statut === 'pret' ? (etat.valeur ?? null) : null;
  });

  private readonly detail = computed(() => {
    const extension = this.extension();
    const cartes = this.etatCartes();
    if (!extension || cartes.statut !== 'pret') return null;
    return detailExtension(extension, cartes.valeur);
  });

  protected readonly resume = computed(() => {
    const detail = this.detail();
    if (!detail) return null;
    const { progression, valeurEur } = detail;
    return {
      progression,
      manque: progression.complete
        ? 'Série complète, bravo !'
        : `Il te manque ${compter(progression.manquantes, 'carte')}`,
      valeur: formaterEuros(valeurEur),
    };
  });

  protected readonly emplacements = computed(() =>
    filtrerEmplacements(this.detail()?.officielles ?? [], this.filtre()),
  );

  protected readonly speciales = computed(() => this.detail()?.speciales ?? []);

  /** Message quand le filtre ne laisse aucune carte. */
  protected readonly vide = computed(() => {
    if (this.emplacements().length > 0) return null;
    return this.filtre() === 'manquantes'
      ? 'Il ne te manque aucune carte : bravo !'
      : 'Tu n’as encore aucune carte de cette série.';
  });

  protected reessayer(): void {
    this.relance.update((n) => n + 1);
  }
}
