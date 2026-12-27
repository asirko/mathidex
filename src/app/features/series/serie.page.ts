import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { combineLatest, from, switchMap } from 'rxjs';

import { EtatEcransService, garderDefilement } from '../../core/etat-ecrans.service';
import { CollectionCard } from '../../data/cartes/collection-card.models';
import { TcgdexSet } from '../../data/tcgdex/tcgdex.models';
import { formaterEuros } from '../collection/collection-vue';
import { Etat, SeriesDonnees, enEtat } from './series-donnees';
import {
  FiltreCartes,
  detailExtension,
  filtrerEmplacements,
  lignesProgression,
  toutReuni,
} from './series-vue';

/**
 * Détail d'une extension (E6-07, maquette D-02 `serie.html`) : progression, valeur, et la
 * grille de ses cartes, les manquantes en pointillés ; puis ses cartes spéciales, comptées à
 * part (ADR 0041).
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

  private readonly etats = inject(EtatEcransService);
  /** Un filtre par série, retrouvé au retour sur sa page (ADR 0050). */
  private readonly filtreGarde = computed(() =>
    this.etats.etat<FiltreCartes>(`serie.${this.id()}.filtre`, 'toutes'),
  );
  protected readonly filtre = computed(() => this.filtreGarde()());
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
    const { progression, progressionSpeciales, valeurEur } = detail;
    let bravo: string | null = null;
    if (toutReuni(progression, progressionSpeciales)) {
      bravo =
        progressionSpeciales.total > 0
          ? 'Tout réuni, même les cartes spéciales : bravo !'
          : 'Série complète, bravo !';
    }
    return {
      lignes: lignesProgression(progression, progressionSpeciales),
      speciales: progressionSpeciales,
      manquantes: progression.manquantes + progressionSpeciales.manquantes,
      bravo,
      valeur: formaterEuros(valeurEur),
    };
  });

  protected readonly emplacements = computed(() =>
    filtrerEmplacements(this.detail()?.officielles ?? [], this.filtre()),
  );

  protected readonly speciales = computed(() =>
    filtrerEmplacements(this.detail()?.speciales ?? [], this.filtre()),
  );

  /** Message quand le filtre ne laisse aucune carte officielle. */
  protected readonly vide = computed(() => {
    if (this.emplacements().length > 0) return null;
    if (this.filtre() === 'possedees' && this.speciales().length > 0) return null;
    return this.filtre() === 'manquantes'
      ? 'Il ne te manque aucune carte de la série : bravo !'
      : 'Tu n’as encore aucune carte de cette série.';
  });

  /** Message quand le filtre ne laisse aucune carte spéciale. */
  protected readonly videSpeciales = computed(() => {
    if (this.speciales().length > 0) return null;
    return this.filtre() === 'manquantes'
      ? 'Tu as toutes les cartes spéciales : bravo !'
      : 'Tu n’as encore aucune carte spéciale de cette série.';
  });

  constructor() {
    garderDefilement(() => `serie.${this.id()}`, computed(() => this.statut() === 'pret'));
  }

  protected filtrerPar(filtre: FiltreCartes): void {
    this.filtreGarde().set(filtre);
  }

  protected reessayer(): void {
    this.relance.update((n) => n + 1);
  }
}
