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

import { LIBELLES_VARIANT, VARIANTS, Variant } from '../../../data/cartes/collection-card.models';
import { CollectionRepository } from '../../../data/cartes/collection-repository';
import { cardImageUrl, estImageAnglaise } from '../../../data/tcgdex/tcgdex-assets';
import { TcgdexCard } from '../../../data/tcgdex/tcgdex.models';
import { TcgdexService } from '../../../data/tcgdex/tcgdex.service';
import { IndexedCard } from '../matching/card-index';
import {
  EXEMPLAIRES_MAX,
  Exemplaires,
  Quantites,
  changerQuantite,
  exemplairesAAjouter,
  libelleAjout,
  quantitesInitiales,
  quantitesPossedees,
  totalExemplaires,
  versionsAAjouter,
} from './choix-variante.models';

/** Carte retenue et ses exemplaires par version, pour l'ajout à la collection (E7-05). */
export interface CarteEtExemplaires {
  carte: IndexedCard;
  /** Une entrée par version, au moins un exemplaire chacune ; jamais vide. */
  exemplaires: Exemplaires[];
  /** Fiche TCGdex (prix Cardmarket…) ; `undefined` si elle n'a pas pu être chargée. */
  fiche: TcgdexCard | undefined;
}

/**
 * Combien d'exemplaires de la carte retenue, et dans quelles versions (E7-04, E7-08,
 * ADR 0052) : le tableau des exemplaires de la fiche, avec une ligne par version que TCGdex
 * connaît (toutes avec « Ma version n'est pas là », ADR 0054), ce que l'enfant en a déjà, et un compteur. N'ajoute rien : émet la carte et ses
 * exemplaires. Style global : modules `exemplaires` et `compteur` (ADR 0015).
 */
@Component({
  selector: 'app-choix-variante',
  templateUrl: './choix-variante.html',
  styleUrl: './choix-variante.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChoixVariante {
  private readonly tcgdex = inject(TcgdexService);
  private readonly repository = inject(CollectionRepository);

  readonly carte = input.required<IndexedCard>();

  readonly choisie = output<CarteEtExemplaires>();
  /** Retour au choix de la carte. */
  readonly changerDeCarte = output<void>();

  protected readonly libelles = LIBELLES_VARIANT;
  protected readonly max = EXEMPLAIRES_MAX;

  /** Fiche TCGdex, pour ses `variants` ; en cache après le premier chargement. */
  private readonly fiche = resource({
    params: () => this.carte().id,
    loader: ({ params: id }) => this.tcgdex.getCard(id).catch(() => undefined),
  });

  protected readonly enChargement = computed(() => this.fiche.isLoading());
  private readonly variants = computed(() =>
    this.fiche.hasValue() ? this.fiche.value()?.variants : undefined,
  );
  private readonly connues = computed(() => versionsAAjouter(this.variants()));
  /** L'enfant a demandé toutes les versions ; oublié en changeant de carte. */
  private readonly toutes = linkedSignal({ source: this.connues, computation: () => false });
  protected readonly versions = computed(() => versionsAAjouter(this.variants(), this.toutes()));
  protected readonly incompletes = computed(() => this.versions().length < VARIANTS.length);
  // D'après les versions connues : tout montrer ne remet pas les compteurs à zéro.
  protected readonly quantites = linkedSignal<Quantites>(() => quantitesInitiales(this.connues()));
  private readonly exemplaires = computed(() =>
    exemplairesAAjouter(this.versions(), this.quantites()),
  );
  protected readonly total = computed(() => totalExemplaires(this.exemplaires()));
  protected readonly libelleAjout = computed(() => libelleAjout(this.total()));

  /**
   * Lignes déjà dans la collection, pour information : le tableau n'attend pas cette
   * lecture, et un échec (`null`) n'empêche pas d'ajouter.
   */
  private readonly lignes = resource({
    params: () => this.carte().id,
    loader: ({ params: id }) => this.repository.lignesDeCarte(id).catch(() => null),
  });
  /** Exemplaires possédés par version ; `null` tant qu'on ne sait pas. */
  protected readonly possedes = computed(() => {
    const lignes = this.lignes.hasValue() ? this.lignes.value() : null;
    return lignes ? quantitesPossedees(lignes) : null;
  });

  protected readonly image = computed(() => cardImageUrl(this.carte().image, 'high'));
  protected readonly imageAnglaise = computed(() => estImageAnglaise(this.carte().image));
  private readonly extensionTcgdex = computed(() =>
    this.fiche.hasValue() ? this.fiche.value()?.set : undefined,
  );
  protected readonly extension = computed(() => this.extensionTcgdex()?.name);
  /** Numéro comme imprimé : « 4/102 », ou seul sans total connu. */
  protected readonly numero = computed(() => {
    const total = this.extensionTcgdex()?.cardCount.official;
    return total ? `${this.carte().localId}/${total}` : this.carte().localId;
  });

  protected montrerToutes(): void {
    this.toutes.set(true);
  }

  protected changer(version: Variant, delta: number): void {
    this.quantites.update((q) => changerQuantite(q, version, delta));
  }

  protected valider(): void {
    if (this.total() === 0) return;
    this.choisie.emit({
      carte: this.carte(),
      exemplaires: this.exemplaires(),
      fiche: this.fiche.hasValue() ? this.fiche.value() : undefined,
    });
  }
}
