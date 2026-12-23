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
  EstimatedPrice,
  LIBELLES_CONDITION,
  LIBELLES_VARIANT,
  Variant,
} from '../../../data/cartes/collection-card.models';
import { CollectionRepository, EcritureRefusee } from '../../../data/cartes/collection-repository';
import { PrixEstimeService } from '../../../data/prix/prix-estime.service';
import { TcgdexCard } from '../../../data/tcgdex/tcgdex.models';
import { TcgdexService } from '../../../data/tcgdex/tcgdex.service';
import { TitreEnteteService } from '../../../layout/shell/titre-entete.service';
import {
  TexteConfirmation,
  conditionsProposees,
  formaterDateLongue,
  historiqueFiche,
  numeroImprime,
  prixFiche,
  rangPrix,
  texteFusion,
  texteRang,
  texteSuppression,
  urlImageFiche,
  variantesProposees,
} from './fiche-carte-vue';

type EtatCartes =
  | { statut: 'chargement' }
  | { statut: 'erreur' }
  | { statut: 'pret'; cartes: CollectionCard[] };

/** Fusion en attente de la confirmation de l'enfant. */
interface FusionEnAttente {
  variante: Variant;
  estimation: EstimatedPrice | null;
  texte: TexteConfirmation;
}

/**
 * Fiche d'une carte de la collection (E6-05, maquette D-02 carte.html) : image, prix et
 * historique, quantité, état, variante, suppression. Un lecteur la voit sans les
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

  /** Id du document de la carte, depuis l'URL `/collection/:id`. */
  readonly id = input.required<string>();

  protected readonly libellesVariant = LIBELLES_VARIANT;
  protected readonly libellesCondition = LIBELLES_CONDITION;

  private readonly confirmationSuppression =
    viewChild<ElementRef<HTMLDialogElement>>('dialogueSuppression');
  private readonly confirmationFusion = viewChild<ElementRef<HTMLDialogElement>>('dialogueFusion');

  private readonly etat = toSignal(
    this.repository.cartes$.pipe(
      map((cartes): EtatCartes => ({ statut: 'pret', cartes })),
      catchError(() => of<EtatCartes>({ statut: 'erreur' })),
      startWith<EtatCartes>({ statut: 'chargement' }),
    ),
    { initialValue: { statut: 'chargement' } as EtatCartes },
  );

  protected readonly statut = computed(() => this.etat().statut);
  private readonly cartes = computed(() => {
    const etat = this.etat();
    return etat.statut === 'pret' ? etat.cartes : [];
  });
  protected readonly carte = computed(() => this.cartes().find((c) => c.id === this.id()) ?? null);

  /** Fiche TCGdex (extension, rareté, variantes existantes), facultative. */
  private readonly infos = toSignal(
    toObservable(computed(() => this.carte()?.tcgdexId ?? null)).pipe(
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
  protected readonly prix = computed(() => {
    const carte = this.carte();
    return carte ? prixFiche(carte, this.maintenant) : null;
  });
  protected readonly historique = computed(() => {
    const carte = this.carte();
    return carte ? historiqueFiche(carte, this.maintenant) : [];
  });
  protected readonly ajouteeLe = computed(() => {
    const carte = this.carte();
    return carte ? formaterDateLongue(carte.addedAt) : '';
  });
  protected readonly rang = computed(() => {
    const carte = this.carte();
    return carte ? texteRang(rangPrix(carte, this.cartes())) : null;
  });

  protected readonly variantes = computed(() => {
    const carte = this.carte();
    return carte ? variantesProposees(carte, this.infos()?.variants) : [];
  });
  protected readonly tousLesEtats = signal(false);
  protected readonly etats = computed(() =>
    conditionsProposees(this.carte()?.condition, this.tousLesEtats()),
  );
  protected readonly etatsCaches = computed(() => this.etats().length < CONDITIONS.length);

  protected readonly suppression = computed(() => {
    const carte = this.carte();
    return carte ? texteSuppression(carte) : null;
  });
  protected readonly fusion = signal<FusionEnAttente | null>(null);

  /** Une écriture longue (variante, suppression) est en cours : boutons désactivés. */
  protected readonly occupe = signal(false);
  protected readonly erreur = signal<string | null>(null);
  /** La carte vient d'être retirée ou déplacée par cette page : on la quitte. */
  private partie = false;
  protected readonly introuvable = computed(
    () => this.statut() === 'pret' && this.carte() === null && !this.partie,
  );

  constructor() {
    // Le nom de la carte en titre de l'en-tête.
    effect(() => this.titreEntete.set(this.carte()?.name ?? null));
    inject(DestroyRef).onDestroy(() => this.titreEntete.set(null));
  }

  protected changerQuantite(delta: number): void {
    const carte = this.carte();
    if (!carte) return;
    const quantity = carte.quantity + delta;
    if (quantity < 1) return;
    this.ecrire(() => this.repository.modifier(carte.id, { quantity }));
  }

  /** Toucher l'état déjà choisi le retire (« je ne sais pas »). */
  protected choisirEtat(condition: Condition): void {
    const carte = this.carte();
    if (!carte) return;
    this.ecrire(() =>
      this.repository.modifier(carte.id, {
        condition: carte.condition === condition ? null : condition,
      }),
    );
  }

  protected async choisirVariante(variante: Variant): Promise<void> {
    const carte = this.carte();
    if (!carte || variante === carte.variant || this.occupe()) return;
    this.occupe.set(true);
    this.erreur.set(null);
    try {
      // Le prix dépend de la variante (ADR 0022) ; sans réseau, il sera relu plus tard.
      const estimation = await this.prixEstime
        .estimer(carte.tcgdexId, variante)
        .catch(() => null);
      const resultat = await this.repository.changerVariante(carte, variante, estimation);
      if (resultat.statut === 'dejaPresente') {
        this.fusion.set({ variante, estimation, texte: texteFusion(carte, resultat.carte) });
        this.confirmationFusion()?.nativeElement.showModal();
      } else {
        await this.allerA(resultat.id);
      }
    } catch (e) {
      this.signaler(e);
    } finally {
      this.occupe.set(false);
    }
  }

  protected async confirmerFusion(): Promise<void> {
    const carte = this.carte();
    const fusion = this.fusion();
    this.fermerFusion();
    if (!carte || !fusion) return;
    this.occupe.set(true);
    try {
      const resultat = await this.repository.changerVariante(
        carte,
        fusion.variante,
        fusion.estimation,
        true,
      );
      if (resultat.statut === 'change') await this.allerA(resultat.id);
    } catch (e) {
      this.signaler(e);
    } finally {
      this.occupe.set(false);
    }
  }

  protected fermerFusion(): void {
    this.confirmationFusion()?.nativeElement.close();
    this.fusion.set(null);
  }

  protected demanderSuppression(): void {
    this.erreur.set(null);
    this.confirmationSuppression()?.nativeElement.showModal();
  }

  protected fermerSuppression(): void {
    this.confirmationSuppression()?.nativeElement.close();
  }

  protected async supprimer(): Promise<void> {
    const carte = this.carte();
    this.fermerSuppression();
    if (!carte) return;
    this.occupe.set(true);
    try {
      this.partie = true;
      await this.repository.supprimer(carte.id);
      await this.router.navigateByUrl('/collection');
    } catch (e) {
      this.partie = false;
      this.signaler(e);
    } finally {
      this.occupe.set(false);
    }
  }

  /** Après un changement de variante, la carte a un nouvel id : la fiche le suit. */
  private async allerA(id: string): Promise<void> {
    if (id === this.id()) return;
    this.partie = true;
    await this.router.navigate(['/collection', id], { replaceUrl: true });
    this.partie = false;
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
