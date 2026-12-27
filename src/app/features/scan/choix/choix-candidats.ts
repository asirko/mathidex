import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
} from '@angular/core';

import { RechercheManuelle } from '../../recherche/recherche-manuelle';
import { ResumeLecture } from '../ecran/scan-ecran';
import { CardCandidate } from '../matching/candidate-ranking';
import { IndexedCard } from '../matching/card-index';
import { vignetteCandidat } from './choix-candidats.models';

/**
 * Écran de choix après une lecture (E7-02, maquette `ecrans/candidats.html`) : ce qui a été
 * lu, puis 1 à 3 cartes TCGdex classées (E5-06), la plus probable en tête. Repli sur la
 * recherche manuelle (E7-03) si aucune ne convient, si rien n'a été trouvé, ou si l'écran
 * est ouvert sans lecture. N'ajoute rien : émet la carte retenue, que le choix de la
 * variante (E7-04) prendra en charge.
 */
@Component({
  selector: 'app-choix-candidats',
  imports: [RechercheManuelle],
  templateUrl: './choix-candidats.html',
  styleUrl: './choix-candidats.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChoixCandidats {
  /** Ce qui a été lu ; `null` quand l'enfant veut chercher à la main d'emblée. */
  readonly lecture = input<ResumeLecture | null>(null);
  /** La carte photographiée, redressée (image locale, jamais envoyée). */
  readonly photo = input<string | null>(null);
  readonly candidats = input<CardCandidate[]>([]);

  readonly carteChoisie = output<IndexedCard>();
  /** Retour à la visée pour reprendre une photo. */
  readonly reprendre = output<void>();

  /** L'enfant a choisi de chercher à la main : l'écran de scan s'en sert pour la suivante. */
  readonly rechercheDemandee = model(false);

  protected readonly vignettes = computed(() => this.candidats().map(vignetteCandidat));
  /** Recherche manuelle : demandée, ou seule possibilité (rien lu, rien trouvé). */
  protected readonly enRecherche = computed(
    () => this.rechercheDemandee() || !this.lecture() || this.vignettes().length === 0,
  );
  protected readonly titre = computed(() =>
    this.enRecherche() ? 'Chercher une carte' : 'Quelle carte ?',
  );

  protected chercherAMain(): void {
    this.rechercheDemandee.set(true);
  }

  protected revenirAuxPropositions(): void {
    this.rechercheDemandee.set(false);
  }

  protected choisir(carte: IndexedCard): void {
    this.carteChoisie.emit(carte);
  }
}
