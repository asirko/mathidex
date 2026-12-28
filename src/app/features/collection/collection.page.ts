import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, from, map, of, startWith, switchMap } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { EtatEcransService } from '../../core/etat-ecrans.service';
import { CollectionCard, LIBELLES_VARIANT } from '../../data/cartes/collection-card.models';
import { CollectionRepository } from '../../data/cartes/collection-repository';
import { ChampExtensions } from './champ-extensions';
import { DefilementVirtuel } from './grille-virtuelle';
import { TcgdexService } from '../../data/tcgdex/tcgdex.service';
import {
  CRITERES_TRI,
  GroupeCarte,
  LIBELLES_CRITERE,
  LIBELLES_SENS,
  SENS_DU_CRITERE,
  TRI_PAR_DEFAUT,
  Tri,
  compter,
  libelleTri,
  filtrer,
  rangsParNom,
  formaterEuros,
  formaterPrix,
  regrouperParCarte,
  resumer,
  trier,
  urlVignette,
  valeurTotale,
} from './collection-vue';
import {
  AUCUN_FILTRE,
  CleListe,
  ExtensionConnue,
  FiltreActif,
  Filtres,
  OptionFiltre,
  appliquerFiltres,
  aucunFiltreDeVersion,
  basculer,
  cartesSansDetails,
  cransDeLaPlage,
  cransPrix,
  eurosCourts,
  filtrerCartes,
  filtresActifs,
  libellePlagePrix,
  nombreDoubles,
  nombreFiltresActifs,
  optionsFiltres,
  plageDesCrans,
  retirerFiltre,
} from './filtres-collection';

/** Pause de frappe après laquelle la recherche s'applique (ADR 0049, D). */
export const DELAI_RECHERCHE_MS = 150;

type EtatCartes =
  { statut: 'chargement' } | { statut: 'erreur' } | { statut: 'pret'; cartes: CollectionCard[] };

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
  cle: CleListe;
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
    prix: carte.prixMax === null ? null : formaterPrix(carte.prixMax, carte.prixMaxApproximatif),
  };
}

/**
 * Page collection (E6-04, E6-08) : les cartes de la collection active en grille, avec recherche,
 * tri et total estimé (le prix vérifié prime sur l'estimation). Recherche, filtres et tri
 * tiennent sur une ligne ; filtres et tri s'ouvrent dans deux volets repliables (E6-09,
 * E6-10), les filtres choisis restent en puces sous la barre. Les extensions, trop nombreuses
 * pour des puces, se cherchent dans un champ (`ChampExtensions`, E6-14). Les filtres par type, version,
 * rareté et extension portent sur les versions, regroupées ensuite par carte (ADR 0032) ;
 * « en double » et le prix portent sur la carte regroupée (ADR 0035). Calculs dans
 * `collection-vue.ts` et `filtres-collection.ts` ; style global : layout `l-cartes`,
 * modules `grille`, `carte`, `outils`, `puce`, `volet`, `plage` (ADR 0015).
 */
@Component({
  selector: 'app-collection-page',
  imports: [ChampExtensions, RouterLink],
  templateUrl: './collection.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CollectionPage {
  private readonly repository = inject(CollectionRepository);
  private readonly tcgdex = inject(TcgdexService);
  private readonly injector = inject(Injector);

  protected readonly collections = inject(CollectionActiveService);
  /** Recherche, tri et filtres sont retrouvés au retour sur la page (ADR 0050). */
  private readonly etats = inject(EtatEcransService);

  protected readonly criteres = CRITERES_TRI;
  protected readonly libellesCritere = LIBELLES_CRITERE;
  protected readonly libellesSens = LIBELLES_SENS;
  protected readonly sensDuCritere = SENS_DU_CRITERE;
  protected readonly eurosCourts = eurosCourts;

  /** Barre collante : ramenée en haut à l'ouverture d'un volet, pour le voir en entier. */
  private readonly outils = viewChild<ElementRef<HTMLElement>>('outils');
  private readonly boiteGrille = viewChild<ElementRef<HTMLElement>>('boiteGrille');

  /** Texte du champ de recherche, tel que tapé. */
  protected readonly saisie = this.etats.etat('collection.recherche', '');
  /** Recherche appliquée : la saisie, `DELAI_RECHERCHE_MS` après la dernière frappe. */
  protected readonly recherche = signal(this.saisie());
  private minuteurRecherche: ReturnType<typeof setTimeout> | undefined;
  protected readonly tri = this.etats.etat<Tri>('collection.tri', TRI_PAR_DEFAUT);
  protected readonly libelleTri = computed(() => libelleTri(this.tri()));
  protected readonly filtres = this.etats.etat<Filtres>('collection.filtres', AUCUN_FILTRE);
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

  /**
   * Noms et ordre des extensions, pour le filtre par extension : une liste TCGdex en cache
   * (ADR 0007). Hors ligne et sans cache, le filtre montre les identifiants.
   */
  private readonly extensions = toSignal(
    from(
      this.tcgdex
        .getSets()
        .then((sets): ExtensionConnue[] => sets.map(({ id, name }) => ({ id, name })))
        .catch((): ExtensionConnue[] => []),
    ),
    { initialValue: [] as ExtensionConnue[] },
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

  /** Toutes les cartes de la collection, versions regroupées (doubles, crans de prix). */
  private readonly toutesRegroupees = computed(() => regrouperParCarte(this.cartes()));

  /**
   * Ordre par nom de toute la collection, calculé une fois par liste et seulement pour le
   * tri par nom : la recherche et les filtres le réutilisent.
   */
  private readonly rangs = computed(() => rangsParNom(this.toutesRegroupees()));

  /**
   * Cartes regroupées après les filtres par version : sans eux, les groupes de toute la
   * collection servent tels quels (un seul regroupement par liste, ADR 0049, D).
   */
  private readonly regroupees = computed(() =>
    aucunFiltreDeVersion(this.filtres())
      ? this.toutesRegroupees()
      : regrouperParCarte(this.versionsFiltrees()),
  );

  /** Cartes qui correspondent aux filtres et à la recherche, versions regroupées. */
  private readonly trouvees = computed(() =>
    filtrer(filtrerCartes(this.regroupees(), this.filtres()), this.recherche()),
  );

  /** Filtres choisis, en puces sous la barre. */
  protected readonly actifs = computed(() => filtresActifs(this.filtres(), this.extensions()));

  protected readonly doubles = computed(() => nombreDoubles(this.toutesRegroupees()));

  /** Crans du double curseur de prix, jusqu'à la carte la plus chère ; vide sans prix connu. */
  protected readonly crans = computed(() => {
    // Une boucle, pas `Math.max(...prix)` : la pile déborde au-delà de ~100 000 valeurs.
    let max: number | null = null;
    for (const { prixMax } of this.toutesRegroupees())
      if (prixMax !== null && (max === null || prixMax > max)) max = prixMax;
    return cransPrix(max);
  });

  /** Position des deux curseurs de prix, en crans. */
  protected readonly cransChoisis = computed(() =>
    cransDeLaPlage(this.crans(), this.filtres().prix),
  );

  protected readonly libellePrix = computed(() => libellePlagePrix(this.filtres().prix));

  protected readonly vignettes = computed(() => {
    const tri = this.tri();
    const rangs = tri.critere === 'nom' ? this.rangs() : undefined;
    return trier(this.trouvees(), tri, rangs).map(versVignette);
  });

  /** Défilement virtuel : seules les rangées proches de l'écran sont dessinées (E10-07). */
  protected readonly defilement = new DefilementVirtuel(
    this.boiteGrille,
    computed(() => this.vignettes().length),
    computed(() => this.collections.active()?.id ?? null),
  );

  /**
   * Nouvelle recherche, nouveaux filtres ou nouveau tri pendant qu'on défile dans la grille :
   * on revient au début des résultats, sinon la grille rétrécie laisse tout en bas.
   */
  private readonly revenirAuDebut = (() => {
    let premiere = true;
    return effect(() => {
      this.recherche();
      this.filtres();
      this.tri();
      untracked(() => {
        if (premiere || !this.defilement.descendu()) {
          premiere = false;
          return;
        }
        afterNextRender(
          () => this.defilement.revenirAuDebut(this.outils()?.nativeElement.offsetHeight ?? 0),
          { injector: this.injector },
        );
      });
    });
  })();

  /** Vignettes des rangées dessinées, avec leur rang dans toute la liste. */
  protected readonly vignettesVisibles = computed(() => {
    const { debut, fin } = this.defilement.tranche();
    return this.vignettes()
      .slice(debut, fin)
      .map((v, i) => ({ ...v, rang: debut + i + 1 }));
  });

  /** Les filtres proposés, sans ceux qui n'ont aucune valeur dans la collection. */
  protected readonly groupesFiltres = computed((): GroupeFiltre[] => {
    const options = optionsFiltres(this.cartes(), this.filtres(), this.extensions());
    const { types, variantes, raretes, extensions } = this.filtres();
    const groupes: GroupeFiltre[] = [
      { cle: 'types', titre: 'Type', options: options.types, choisies: types },
      { cle: 'extensions', titre: 'Extension', options: options.extensions, choisies: extensions },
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
    return n === 0
      ? null
      : `${compter(n, 'carte')} sans prix connu, pas comptée${n > 1 ? 's' : ''}.`;
  });

  /**
   * Ouvre ou ferme un volet. À l'ouverture, la barre remonte en haut de la zone de contenu :
   * le volet y a toute la hauteur jusqu'à la navigation, son pied compris.
   */
  protected basculerVolet(volet: Volet): void {
    this.volet.update((ouvert) => (ouvert === volet ? null : volet));
    if (this.volet() === null) return;
    afterNextRender(
      () => this.outils()?.nativeElement.scrollIntoView?.({ block: 'start', behavior: 'smooth' }),
      { injector: this.injector },
    );
  }

  protected basculerFiltre(cle: CleListe, valeur: string): void {
    this.filtres.update((filtres) => ({
      ...filtres,
      [cle]: basculer(filtres[cle] as readonly string[], valeur),
    }));
  }

  protected basculerDoubles(): void {
    this.filtres.update((filtres) => ({ ...filtres, doubles: !filtres.doubles }));
  }

  /**
   * Un curseur de prix bouge. Il ne peut pas dépasser l'autre : on le remet à sa hauteur,
   * dans le champ aussi (sa valeur affichée a déjà bougé).
   */
  protected choisirPrix(bout: 'debut' | 'fin', evenement: Event): void {
    const champ = evenement.target as HTMLInputElement;
    const [debut, fin] = this.cransChoisis();
    const cran = Number(champ.value);
    const borne = bout === 'debut' ? Math.min(cran, fin) : Math.max(cran, debut);
    champ.value = String(borne);
    const plage =
      bout === 'debut'
        ? plageDesCrans(this.crans(), borne, fin)
        : plageDesCrans(this.crans(), debut, borne);
    this.filtres.update((filtres) => ({ ...filtres, prix: plage }));
  }

  protected retirer(filtre: FiltreActif): void {
    this.filtres.update((filtres) => retirerFiltre(filtres, filtre));
  }

  protected effacerFiltres(): void {
    this.filtres.set(AUCUN_FILTRE);
  }

  /** Choisir un tri referme son volet : un seul geste pour l'enfant. */
  protected choisirTri(tri: Tri): void {
    this.tri.set(tri);
    this.volet.set(null);
  }

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.minuteurRecherche));
  }

  /** La recherche suit la frappe avec un peu de retard ; un champ vidé s'applique tout de suite. */
  protected chercher(evenement: Event): void {
    const texte = (evenement.target as HTMLInputElement).value;
    this.saisie.set(texte);
    clearTimeout(this.minuteurRecherche);
    if (texte.trim() === '') this.recherche.set(texte);
    else this.minuteurRecherche = setTimeout(() => this.recherche.set(texte), DELAI_RECHERCHE_MS);
  }

  protected reessayer(): void {
    this.relance.update((n) => n + 1);
  }
}
