import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CollectionCard, LIBELLES_VARIANT } from '../../data/cartes/collection-card.models';
import { CollectionRepository } from '../../data/cartes/collection-repository';
import {
  LIBELLES_TRI,
  TRIS,
  Tri,
  compter,
  filtrer,
  formaterEuros,
  prixAffiche,
  resumer,
  trier,
  urlVignette,
} from './collection-vue';

type EtatCartes =
  | { statut: 'chargement' }
  | { statut: 'erreur' }
  | { statut: 'pret'; cartes: CollectionCard[] };

/** Vignette prête à afficher. */
interface Vignette {
  id: string;
  nom: string;
  numero: string;
  image: string | null;
  quantite: number;
  /** Libellé de la variante, sauf pour une carte normale. */
  variante: string | null;
  prix: string | null;
}

function versVignette(carte: CollectionCard): Vignette {
  const prix = prixAffiche(carte);
  return {
    id: carte.id,
    nom: carte.name,
    numero: carte.localId,
    image: urlVignette(carte.imageUrl),
    quantite: carte.quantity,
    variante: carte.variant === 'normal' ? null : LIBELLES_VARIANT[carte.variant],
    prix: prix === null ? null : formaterEuros(prix),
  };
}

/**
 * Page collection (E6-04) : les cartes de la collection active en grille, avec recherche,
 * tri et total estimé (le prix vérifié prime sur l'estimation). Calculs dans
 * `collection-vue.ts` ; style global : layout `l-cartes`, modules `grille`, `carte`,
 * `recherche`, `puce` (ADR 0015).
 */
@Component({
  selector: 'app-collection-page',
  imports: [RouterLink],
  templateUrl: './collection.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CollectionPage {
  private readonly repository = inject(CollectionRepository);
  protected readonly collections = inject(CollectionActiveService);

  protected readonly tris = TRIS;
  protected readonly libellesTri = LIBELLES_TRI;

  protected readonly recherche = signal('');
  protected readonly tri = signal<Tri>('prix');
  private readonly relance = signal(0);

  private readonly etat = toSignal(
    toObservable(this.relance).pipe(
      switchMap(() =>
        this.repository.cartes$.pipe(
          map((cartes): EtatCartes => ({ statut: 'pret', cartes })),
          catchError(() => of<EtatCartes>({ statut: 'erreur' })),
          startWith<EtatCartes>({ statut: 'chargement' }),
        ),
      ),
    ),
    { initialValue: { statut: 'chargement' } as EtatCartes },
  );

  protected readonly statut = computed(() => this.etat().statut);
  private readonly cartes = computed(() => {
    const etat = this.etat();
    return etat.statut === 'pret' ? etat.cartes : [];
  });

  /** Résumé de toute la collection, quelle que soit la recherche. */
  protected readonly resume = computed(() => resumer(this.cartes()));
  protected readonly total = computed(() => formaterEuros(this.resume().totalEur));

  protected readonly vignettes = computed(() =>
    trier(filtrer(this.cartes(), this.recherche()), this.tri()).map(versVignette),
  );

  protected readonly compte = computed(() => {
    const { differentes, exemplaires } = this.resume();
    const trouvees = this.vignettes().length;
    if (this.recherche().trim()) {
      return trouvees === 0
        ? 'Aucune carte ne correspond.'
        : `${compter(trouvees, 'carte trouvée', 'cartes trouvées')} sur ${differentes}`;
    }
    return `${compter(differentes, 'carte différente', 'cartes différentes')}, ${exemplaires} en tout`;
  });

  protected readonly sansPrix = computed(() => {
    const n = this.resume().sansPrix;
    return n === 0 ? null : `${compter(n, 'carte')} sans prix connu, pas comptée${n > 1 ? 's' : ''}.`;
  });

  protected chercher(evenement: Event): void {
    this.recherche.set((evenement.target as HTMLInputElement).value);
  }

  protected reessayer(): void {
    this.relance.update((n) => n + 1);
  }
}
