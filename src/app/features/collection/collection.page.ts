import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CollectionCard, LIBELLES_VARIANT } from '../../data/cartes/collection-card.models';
import { CollectionRepository } from '../../data/cartes/collection-repository';
import {
  GroupeCarte,
  LIBELLES_TRI,
  TRIS,
  Tri,
  compter,
  filtrer,
  formaterEuros,
  regrouperParCarte,
  resumer,
  trier,
  urlVignette,
  valeurTotale,
} from './collection-vue';
import {
  AUCUN_FILTRE,
  Filtres,
  OptionFiltre,
  appliquerFiltres,
  basculer,
  cartesSansDetails,
  nombreFiltresActifs,
  optionsFiltres,
} from './filtres-collection';

type EtatCartes =
  | { statut: 'chargement' }
  | { statut: 'erreur' }
  | { statut: 'pret'; cartes: CollectionCard[] };

/** Vignette prête à afficher : une carte, toutes versions regroupées (ADR 0032). */
interface Vignette {
  /** `tcgdexId` de la carte : l'URL de sa fiche. */
  id: string;
  nom: string;
  numero: string;
  image: string | null;
  /** Exemplaires, toutes versions comprises. */
  quantite: number;
  /** « Reverse » pour une seule version autre que la normale, « 2 versions », sinon `null`. */
  variante: string | null;
  /** Prix unitaire de la version la plus chère. */
  prix: string | null;
}

/** Bloc repliable ouvert sous la recherche (E6-09) : un seul à la fois. */
type Volet = 'filtres' | 'tri';

/** Un filtre du volet « Filtres », prêt à afficher. */
interface GroupeFiltre {
  cle: keyof Filtres;
  titre: string;
  options: OptionFiltre[];
  choisies: readonly string[];
}

function versVignette(carte: GroupeCarte): Vignette {
  const [premiere] = carte.versions;
  let variante: string | null = null;
  if (carte.versions.length > 1) variante = compter(carte.versions.length, 'version');
  else if (premiere.variant !== 'normal') variante = LIBELLES_VARIANT[premiere.variant];
  return {
    id: carte.id,
    nom: carte.name,
    numero: carte.localId,
    image: urlVignette(carte.imageUrl),
    quantite: carte.quantite,
    variante,
    prix: carte.prixMax === null ? null : formaterEuros(carte.prixMax),
  };
}

/**
 * Page collection (E6-04, E6-08) : les cartes de la collection active en grille, avec recherche,
 * tri et total estimé (le prix vérifié prime sur l'estimation). Filtres par type, version
 * et rareté, et tris, dans deux volets repliables pour ne pas alourdir la page (E6-09) : les
 * filtres portent sur les versions, regroupées ensuite par carte (ADR 0032). Calculs dans
 * `collection-vue.ts` et `filtres-collection.ts` ; style global : layout `l-cartes`,
 * modules `grille`, `carte`, `recherche`, `puce`, `volet` (ADR 0015).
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
  protected readonly filtres = signal<Filtres>(AUCUN_FILTRE);
  /** Volet ouvert, ou `null` : tous deux sont fermés à l'arrivée sur la page. */
  protected readonly volet = signal<Volet | null>(null);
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

  /** Résumé de toute la collection, quels que soient la recherche et les filtres. */
  protected readonly resume = computed(() => resumer(this.cartes()));
  protected readonly total = computed(() => formaterEuros(this.resume().totalEur));

  protected readonly nombreFiltres = computed(() => nombreFiltresActifs(this.filtres()));

  /** Nom du bouton « Filtres » pour un lecteur d'écran : « Filtres, 2 choisis ». */
  protected readonly libelleFiltres = computed(() => {
    const n = this.nombreFiltres();
    return n === 0 ? 'Filtres' : `Filtres, ${compter(n, 'choisi')}`;
  });

  /**
   * Versions qui passent les filtres. Filtrer avant de regrouper : avec « Reverse », la
   * vignette d'une carte ne montre que sa reverse, avec son prix et sa quantité.
   */
  private readonly versionsFiltrees = computed(() =>
    appliquerFiltres(this.cartes(), this.filtres()),
  );

  /** Cartes qui correspondent aux filtres et à la recherche, versions regroupées. */
  private readonly trouvees = computed(() =>
    filtrer(regrouperParCarte(this.versionsFiltrees()), this.recherche()),
  );

  protected readonly vignettes = computed(() =>
    trier(this.trouvees(), this.tri()).map(versVignette),
  );

  /** Les filtres proposés, sans ceux qui n'ont aucune valeur dans la collection. */
  protected readonly groupesFiltres = computed((): GroupeFiltre[] => {
    const options = optionsFiltres(this.cartes(), this.filtres());
    const { types, variantes, raretes } = this.filtres();
    const groupes: GroupeFiltre[] = [
      { cle: 'types', titre: 'Type', options: options.types, choisies: types },
      { cle: 'variantes', titre: 'Version', options: options.variantes, choisies: variantes },
      { cle: 'raretes', titre: 'Rareté', options: options.raretes, choisies: raretes },
    ];
    return groupes.filter((g) => g.options.length > 0);
  });

  /** Cartes que les filtres par type et par rareté ne voient pas encore (ADR 0034). */
  protected readonly sansDetails = computed(() => {
    const n = cartesSansDetails(this.cartes());
    if (n === 0) return null;
    const debut =
      n === 1
        ? 'Une carte attend encore son type et sa rareté : elle n’apparaît'
        : `${n} cartes attendent encore leur type et leur rareté : elles n’apparaissent`;
    return `${debut} pas dans ces filtres pour l’instant.`;
  });

  protected readonly compte = computed(() => {
    const { differentes, exemplaires } = this.resume();
    if (this.recherche().trim() || this.nombreFiltres() > 0) {
      const trouvees = this.trouvees();
      if (trouvees.length === 0) return 'Aucune carte ne correspond.';
      const nombre = compter(trouvees.length, 'carte trouvée', 'cartes trouvées');
      // La valeur des cartes trouvées : « mes Pokémon Feu valent 34 € ».
      const valeur = valeurTotale(trouvees.flatMap((carte) => carte.versions));
      return `${nombre} sur ${differentes}, pour ${formaterEuros(valeur)}`;
    }
    return `${compter(differentes, 'carte différente', 'cartes différentes')}, ${exemplaires} en tout`;
  });

  protected readonly sansPrix = computed(() => {
    const n = this.resume().sansPrix;
    return n === 0 ? null : `${compter(n, 'carte')} sans prix connu, pas comptée${n > 1 ? 's' : ''}.`;
  });

  protected basculerVolet(volet: Volet): void {
    this.volet.update((ouvert) => (ouvert === volet ? null : volet));
  }

  protected basculerFiltre(cle: keyof Filtres, valeur: string): void {
    this.filtres.update((filtres) => ({
      ...filtres,
      [cle]: basculer(filtres[cle] as readonly string[], valeur),
    }));
  }

  protected effacerFiltres(): void {
    this.filtres.set(AUCUN_FILTRE);
  }

  /** Choisir un tri referme son volet : un seul geste pour l'enfant. */
  protected choisirTri(tri: Tri): void {
    this.tri.set(tri);
    this.volet.set(null);
  }

  protected chercher(evenement: Event): void {
    this.recherche.set((evenement.target as HTMLInputElement).value);
  }

  protected reessayer(): void {
    this.relance.update((n) => n + 1);
  }
}
