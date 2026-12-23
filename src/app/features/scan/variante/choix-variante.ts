import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  resource,
} from '@angular/core';

import { LIBELLES_VARIANT, Variant } from '../../../data/cartes/collection-card.models';
import { cardImageUrl } from '../../../data/tcgdex/tcgdex-assets';
import { TcgdexCard } from '../../../data/tcgdex/tcgdex.models';
import { TcgdexService } from '../../../data/tcgdex/tcgdex.service';
import { IndexedCard } from '../matching/card-index';
import {
  Finition,
  finitionParDefaut,
  varianteChoisie,
  variantesProposees,
} from './choix-variante.models';

/** Carte retenue et sa variante, pour l'ajout à la collection (E7-05). */
export interface CarteEtVariante {
  carte: IndexedCard;
  variant: Variant;
  /** Fiche TCGdex (prix Cardmarket…) ; `undefined` si elle n'a pas pu être chargée. */
  fiche: TcgdexCard | undefined;
}

/**
 * Choix de la version de la carte retenue (E7-04, maquette `ecrans/candidats.html`) :
 * finition (Normale, Reverse, Holo) et case « Édition 1 », limitées à ce que TCGdex connaît
 * de la carte. N'ajoute rien : émet la carte et sa variante.
 */
@Component({
  selector: 'app-choix-variante',
  templateUrl: './choix-variante.html',
  styleUrl: './choix-variante.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChoixVariante {
  private readonly tcgdex = inject(TcgdexService);

  readonly carte = input.required<IndexedCard>();

  readonly choisie = output<CarteEtVariante>();
  /** Retour au choix de la carte. */
  readonly changerDeCarte = output<void>();

  protected readonly libelles = LIBELLES_VARIANT;

  /** Fiche TCGdex, pour ses `variants` ; en cache après le premier chargement. */
  private readonly fiche = resource({
    params: () => this.carte().id,
    loader: ({ params: id }) => this.tcgdex.getCard(id).catch(() => undefined),
  });

  protected readonly enChargement = computed(() => this.fiche.isLoading());
  protected readonly proposees = computed(() =>
    variantesProposees(this.fiche.hasValue() ? this.fiche.value()?.variants : undefined),
  );
  protected readonly finition = linkedSignal(() => finitionParDefaut(this.proposees().finitions));
  protected readonly editionUn = linkedSignal(() => {
    this.proposees();
    return false;
  });

  protected readonly image = computed(() => cardImageUrl(this.carte().image, 'high'));
  private readonly extensionTcgdex = computed(() =>
    this.fiche.hasValue() ? this.fiche.value()?.set : undefined,
  );
  protected readonly extension = computed(() => this.extensionTcgdex()?.name);
  /** Numéro comme imprimé : « 4/102 », ou seul sans total connu. */
  protected readonly numero = computed(() => {
    const total = this.extensionTcgdex()?.cardCount.official;
    return total ? `${this.carte().localId}/${total}` : this.carte().localId;
  });

  protected choisirFinition(finition: Finition): void {
    this.finition.set(finition);
  }

  protected basculerEditionUn(coche: boolean): void {
    this.editionUn.set(coche);
  }

  protected valider(): void {
    this.choisie.emit({
      carte: this.carte(),
      variant: varianteChoisie(this.finition(), this.editionUn() && this.proposees().editionUn),
      fiche: this.fiche.hasValue() ? this.fiche.value() : undefined,
    });
  }
}
