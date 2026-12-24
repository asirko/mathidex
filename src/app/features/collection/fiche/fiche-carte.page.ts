import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, distinctUntilChanged, from, map, of, startWith, switchMap } from 'rxjs';

import { CollectionActiveService } from '../../../core/collection-active.service';
import {
  CONDITIONS,
  CollectionCard,
  Condition,
  LIBELLES_CONDITION,
  LIBELLES_VARIANT,
  Variant,
} from '../../../data/cartes/collection-card.models';
import { CollectionRepository, EcritureRefusee } from '../../../data/cartes/collection-repository';
import { PrixEstimeService } from '../../../data/prix/prix-estime.service';
import { TcgdexCard } from '../../../data/tcgdex/tcgdex.models';
import { TcgdexService } from '../../../data/tcgdex/tcgdex.service';
import { TitreEnteteService } from '../../../layout/shell/titre-entete.service';
import { regrouperParCarte } from '../collection-vue';
import {
  conditionsProposees,
  formaterDateLongue,
  historiqueFiche,
  numeroImprime,
  prixVersion,
  rangPrix,
  tcgdexIdDeLUrl,
  texteRang,
  texteSuppression,
  urlImageFiche,
  valeurFiche,
  versionsAjoutables,
} from './fiche-carte-vue';

type EtatCartes =
  | { statut: 'chargement' }
  | { statut: 'erreur' }
  | { statut: 'pret'; cartes: CollectionCard[] };

/**
 * Fiche d'une carte de la collection (E6-05, E6-08, maquette D-02 carte.html) : image,
 * valeur, et chaque version possédée avec son prix, sa quantité, son état et son
 * historique ; ajout et retrait de versions (ADR 0032). Un lecteur la voit sans les
 * boutons de modification (ADR 0017). Calculs dans `fiche-carte-vue.ts` ; style global :
 * layout `l-fiche`, modules `panneau`, `compteur`, `puce`, `dialogue` (ADR 0015).
 */
@Component({
  selector: 'app-fiche-carte-page',
  imports: [RouterLink],
  templateUrl: './fiche-carte.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FicheCartePage {
  private readonly repository = inject(CollectionRepository);
  private readonly tcgdex = inject(TcgdexService);
  private readonly prixEstime = inject(PrixEstimeService);
  private readonly router = inject(Router);
  private readonly titreEntete = inject(TitreEnteteService).titre;
  protected readonly collections = inject(CollectionActiveService);

  /** `tcgdexId` de la carte (ou id d'une de ses versions), depuis l'URL `/collection/:id`. */
  readonly id = input.required<string>();

  protected readonly libellesVariant = LIBELLES_VARIANT;
  protected readonly libellesCondition = LIBELLES_CONDITION;

  private readonly confirmationSuppression =
    viewChild<ElementRef<HTMLDialogElement>>('dialogueSuppression');

  private readonly etat = toSignal(
    this.repository.cartes$.pipe(
      map((cartes): EtatCartes => ({ statut: 'pret', cartes })),
      catchError(() => of<EtatCartes>({ statut: 'erreur' })),
      startWith<EtatCartes>({ statut: 'chargement' }),
    ),
    { initialValue: { statut: 'chargement' } as EtatCartes },
  );

  protected readonly statut = computed(() => this.etat().statut);
  private readonly groupes = computed(() => {
    const etat = this.etat();
    return etat.statut === 'pret' ? regrouperParCarte(etat.cartes) : [];
  });
  /** La carte et toutes ses versions possédées. */
  protected readonly carte = computed(() => {
    const tcgdexId = tcgdexIdDeLUrl(this.id());
    return this.groupes().find((g) => g.id === tcgdexId) ?? null;
  });

  /** Fiche TCGdex (extension, rareté, versions existantes), facultative. */
  private readonly infos = toSignal(
    toObservable(computed(() => this.carte()?.id ?? null)).pipe(
      distinctUntilChanged(),
      switchMap((tcgdexId) =>
        tcgdexId
          ? from(this.tcgdex.getCard(tcgdexId)).pipe(catchError(() => of(undefined)))
          : of(undefined),
      ),
    ),
    { initialValue: undefined as TcgdexCard | undefined },
  );

  protected readonly image = computed(() => {
    const carte = this.carte();
    return carte ? urlImageFiche(carte.imageUrl) : null;
  });
  protected readonly extension = computed(() => this.infos()?.set.name ?? null);
  protected readonly rarete = computed(() => this.infos()?.rarity ?? null);
  protected readonly numero = computed(() => {
    const carte = this.carte();
    return carte ? numeroImprime(carte.localId, this.infos()?.set.cardCount.official) : '';
  });

  private readonly maintenant = new Date();
  protected readonly valeur = computed(() => {
    const carte = this.carte();
    return carte ? valeurFiche(carte, this.maintenant) : null;
  });
  protected readonly ajouteeLe = computed(() => {
    const carte = this.carte();
    return carte ? formaterDateLongue(carte.premierAjout) : '';
  });
  protected readonly rang = computed(() => {
    const carte = this.carte();
    return carte ? texteRang(rangPrix(carte, this.groupes())) : null;
  });

  /** Versions dont l'enfant a demandé tous les états. */
  private readonly tousLesEtats = signal<ReadonlySet<Variant>>(new Set());

  /** Une ligne par version possédée. */
  protected readonly versions = computed(() => {
    const carte = this.carte();
    if (!carte) return [];
    const tous = this.tousLesEtats();
    return carte.versions.map((version) => {
      const etats = conditionsProposees(version.condition, tous.has(version.variant));
      return {
        carte: version,
        libelle: LIBELLES_VARIANT[version.variant],
        prix: prixVersion(version),
        etats,
        etatsCaches: etats.length < CONDITIONS.length,
        historique: historiqueFiche(version, this.maintenant),
      };
    });
  });
  /** Historiques de prix à montrer : ceux des versions dont le prix a changé. */
  protected readonly historiques = computed(() =>
    this.versions().filter((v) => v.historique.length > 1),
  );

  protected readonly ajoutables = computed(() => {
    const carte = this.carte();
    return carte
      ? versionsAjoutables(
          carte.versions.map((v) => v.variant),
          this.infos()?.variants,
        )
      : [];
  });

  /** Version dont le retrait attend la confirmation de l'enfant. */
  protected readonly aRetirer = signal<CollectionCard | null>(null);
  protected readonly suppression = computed(() => {
    const version = this.aRetirer();
    const carte = this.carte();
    return version && carte ? texteSuppression(version, carte.versions.length === 1) : null;
  });

  /** Une écriture longue (ajout de version, retrait) est en cours : boutons désactivés. */
  protected readonly occupe = signal(false);
  protected readonly erreur = signal<string | null>(null);
  /** La carte vient d'être retirée par cette page : on la quitte. */
  private partie = false;
  protected readonly introuvable = computed(
    () => this.statut() === 'pret' && this.carte() === null && !this.partie,
  );

  constructor() {
    // Le nom de la carte en titre de l'en-tête.
    effect(() => this.titreEntete.set(this.carte()?.name ?? null));
    inject(DestroyRef).onDestroy(() => this.titreEntete.set(null));
  }

  /** Le compteur s'arrête à 1 : pour ne plus avoir une version, on la retire. */
  protected changerQuantite(version: CollectionCard, delta: number): void {
    const quantity = version.quantity + delta;
    if (quantity < 1) return;
    this.ecrire(() => this.repository.modifier(version.id, { quantity }));
  }

  /** Toucher l'état déjà choisi le retire (« je ne sais pas »). */
  protected choisirEtat(version: CollectionCard, condition: Condition): void {
    this.ecrire(() =>
      this.repository.modifier(version.id, {
        condition: version.condition === condition ? null : condition,
      }),
    );
  }

  protected montrerTousLesEtats(variante: Variant): void {
    this.tousLesEtats.update((tous) => new Set([...tous, variante]));
  }

  /** Ajoute la carte dans une autre version, en un exemplaire, avec son propre prix. */
  protected async ajouterVersion(variante: Variant): Promise<void> {
    const carte = this.carte();
    if (!carte || this.occupe()) return;
    const [modele] = carte.versions;
    this.occupe.set(true);
    this.erreur.set(null);
    try {
      // Le prix dépend de la version (ADR 0022) ; sans réseau, il sera relu plus tard.
      // Les détails sont ceux de la carte : à défaut de TCGdex, ceux d'une version déjà là
      // (ADR 0034).
      const lecture = await this.prixEstime
        .lire(carte.id, variante)
        .catch(() => ({ estimation: null, details: null }));
      const details = lecture.details ?? carte.versions.find((v) => v.details)?.details;
      await this.repository.ajouter({
        tcgdexId: carte.id,
        setId: modele.setId,
        localId: modele.localId,
        name: modele.name,
        imageUrl: carte.imageUrl,
        variant: variante,
        estimatedPrice: lecture.estimation,
        ...(details && { details }),
      });
    } catch (e) {
      this.signaler(e);
    } finally {
      this.occupe.set(false);
    }
  }

  protected demanderSuppression(version: CollectionCard): void {
    this.erreur.set(null);
    this.aRetirer.set(version);
    this.confirmationSuppression()?.nativeElement.showModal();
  }

  protected fermerSuppression(): void {
    this.confirmationSuppression()?.nativeElement.close();
    this.aRetirer.set(null);
  }

  protected async supprimer(): Promise<void> {
    const version = this.aRetirer();
    const derniere = this.carte()?.versions.length === 1;
    this.fermerSuppression();
    if (!version) return;
    this.occupe.set(true);
    try {
      // Sans sa dernière version, la carte quitte la collection : on revient à la liste.
      if (derniere) this.partie = true;
      await this.repository.supprimer(version.id);
      if (derniere) await this.router.navigateByUrl('/collection');
    } catch (e) {
      this.partie = false;
      this.signaler(e);
    } finally {
      this.occupe.set(false);
    }
  }

  /**
   * Petite modification (quantité, état) : la collection affichée suit tout de suite
   * (Firestore applique l'écriture en local) ; on n'attend pas le serveur pour continuer.
   */
  private ecrire(action: () => Promise<void>): void {
    this.erreur.set(null);
    action().catch((e: unknown) => this.signaler(e));
  }

  private signaler(e: unknown): void {
    this.erreur.set(
      e instanceof EcritureRefusee
        ? e.message
        : 'Impossible d’enregistrer ce changement. Vérifie la connexion à Internet, puis réessaie.',
    );
  }
}
