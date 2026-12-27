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

import { CourbeComponent } from '../../tresor/graphiques/courbe.component';
import { catchError, distinctUntilChanged, from, map, of, startWith, switchMap } from 'rxjs';

import { CollectionActiveService } from '../../../core/collection-active.service';
import {
  CONDITIONS,
  CollectionCard,
  Condition,
  LIBELLES_CONDITION,
  LIBELLES_VARIANT,
  VARIANTS,
  Variant,
} from '../../../data/cartes/collection-card.models';
import {
  CollectionRepository,
  EcritureRefusee,
  PRIX_VERIFIE_MAX,
  avecPrixDeLaSoeur,
  changementVersion,
  parAnciennete,
  soeurDeVersion,
} from '../../../data/cartes/collection-repository';
import { PrixEstimeService } from '../../../data/prix/prix-estime.service';
import { estImageAnglaise } from '../../../data/tcgdex/tcgdex-assets';
import { TcgdexCard } from '../../../data/tcgdex/tcgdex.models';
import { TcgdexService } from '../../../data/tcgdex/tcgdex.service';
import { TitreEnteteService } from '../../../layout/shell/titre-entete.service';
import { GroupeCarte, regrouperParCarte } from '../collection-vue';
import {
  badgePrix,
  ecartPrix,
  formaterDateLongue,
  historiquesParVersion,
  lienCardmarketEdition1,
  lirePrixSaisi,
  numeroImprime,
  prixVersion,
  rangPrix,
  saisieInitiale,
  RANG_MAX,
  tcgdexIdDeLUrl,
  texteRang,
  texteEcartPrix,
  texteRepriseCardmarket,
  texteSuppression,
  urlImageFiche,
  valeurFiche,
} from './fiche-carte-vue';

/** Case du tableau en cours d'édition ; `nouvelle` : la ligne « Ajouter une version ». */
export type Edition =
  | { ligne: string; champ: 'version' | 'etat' | 'prix' | 'quantite' }
  | { ligne: 'nouvelle'; champ: 'version' };

type EtatCartes =
  { statut: 'chargement' } | { statut: 'erreur' } | { statut: 'pret'; cartes: CollectionCard[] };

/**
 * Même carte, mêmes lignes au contenu près : chaque liste reçue est une nouvelle conversion,
 * on compare donc les données (quelques lignes, c'est peu coûteux).
 */
function memesLignes(a: GroupeCarte | null, b: GroupeCarte | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.versions.length !== b.versions.length) return false;
  return JSON.stringify(a.versions) === JSON.stringify(b.versions);
}

/**
 * Fiche d'une carte de la collection (E6-05, E6-08, maquette D-02 carte.html) : image,
 * valeur, historique des prix, et le tableau des exemplaires (E6-11, E8-04, ADR 0036) : une ligne
 * par document (version, état, prix, quantité), chaque case éditable dans un petit bloc ouvert
 * sous sa ligne, une corbeille, et « Ajouter une version ». Un lecteur la voit sans rien
 * pouvoir modifier (ADR 0017). Calculs dans `fiche-carte-vue.ts` ; style global : layout
 * `l-fiche`, modules `panneau`, `exemplaires`, `compteur`, `puce`, `dialogue` (ADR 0015).
 */
@Component({
  selector: 'app-fiche-carte-page',
  imports: [RouterLink, CourbeComponent],
  templateUrl: './fiche-carte.page.html',
  // Échap referme le bloc d'édition ouvert.
  host: { '(document:keydown.escape)': 'fermer()' },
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
  protected readonly conditions = CONDITIONS;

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
  /**
   * La carte et toutes ses versions possédées. Seules ses lignes sont regroupées, pas
   * toute la collection (ADR 0048) ; la carte reste la même tant que ses lignes ne changent
   * pas, pour que la fiche ne se recalcule pas à chaque écriture d'une autre carte.
   */
  protected readonly carte = computed(
    () => {
      const etat = this.etat();
      if (etat.statut !== 'pret') return null;
      const tcgdexId = tcgdexIdDeLUrl(this.id());
      const [carte] = regrouperParCarte(etat.cartes.filter((c) => c.tcgdexId === tcgdexId));
      return carte ?? null;
    },
    { equal: memesLignes },
  );

  /** Fiche TCGdex (extension, rareté), facultative. */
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
  protected readonly imageAnglaise = computed(() => estImageAnglaise(this.image()));
  protected readonly extension = computed(() => this.infos()?.set.name ?? null);
  protected readonly rarete = computed(() => this.infos()?.rarity ?? null);
  protected readonly numero = computed(() => {
    const carte = this.carte();
    return carte ? numeroImprime(carte.localId, this.infos()?.set.cardCount.official) : '';
  });

  /** Annonces Cardmarket en Édition 1, proposées à la saisie du prix (ADR 0053). */
  protected readonly lienEdition1 = computed(() =>
    lienCardmarketEdition1(this.infos()?.cardmarket?.idProduct),
  );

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
    const etat = this.etat();
    if (!carte || etat.statut !== 'pret') return null;
    return texteRang(rangPrix(carte, etat.cartes, RANG_MAX));
  });

  /** Une ligne par document, de la plus ancienne à la plus récente : elles ne bougent pas. */
  protected readonly lignes = computed(() => {
    const carte = this.carte();
    if (!carte) return [];
    return parAnciennete(carte.versions).map((ligne) => ({
      carte: ligne,
      libelle: LIBELLES_VARIANT[ligne.variant],
      prix: prixVersion(ligne),
      verifie: ligne.verifiedPrice !== undefined,
      badge: ligne.verifiedPrice ? badgePrix(ligne.verifiedPrice, this.maintenant) : null,
      etat: ligne.condition ? LIBELLES_CONDITION[ligne.condition] : null,
    }));
  });

  /** Lignes dont l'estimation s'écarte fortement du prix vérifié (E8-07) : un message chacune. */
  protected readonly alertesPrix = computed(() =>
    this.lignes().flatMap((l) => {
      const ecart = ecartPrix(l.carte);
      if (!ecart) return [];
      const ligne = l.etat ? `${l.libelle} (${l.etat})` : l.libelle;
      return [{ id: l.carte.id, texte: texteEcartPrix(ligne, ecart) }];
    }),
  );

  /** Historiques de prix à montrer : un par version dont le prix a changé. */
  protected readonly historiques = computed(() => {
    const carte = this.carte();
    return carte ? historiquesParVersion(carte.versions, this.maintenant) : [];
  });
  /** Plusieurs versions : chaque historique porte le nom de la sienne. */
  protected readonly plusieursVersions = computed(
    () => new Set(this.carte()?.versions.map((v) => v.variant)).size > 1,
  );

  /** Case ouverte ; une seule à la fois. */
  protected readonly edition = signal<Edition | null>(null);

  /** Toutes les versions : celles que TCGdex annonce sont parfois incomplètes (ADR 0054). */
  protected readonly versions = VARIANTS;

  /** Ligne dont le retrait attend la confirmation de l'enfant. */
  protected readonly aRetirer = signal<CollectionCard | null>(null);
  protected readonly suppression = computed(() => {
    const version = this.aRetirer();
    const carte = this.carte();
    return version && carte ? texteSuppression(version, carte.versions.length === 1) : null;
  });

  /** Une écriture longue (ajout ou changement de version, retrait) : boutons désactivés. */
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

  /** Ouvre la case touchée, ou la referme si elle était ouverte. */
  protected basculer(edition: Edition): void {
    const ouverte = this.edition();
    this.erreurPrix.set(null);
    this.edition.set(
      ouverte?.ligne === edition.ligne && ouverte.champ === edition.champ ? null : edition,
    );
  }

  /** Prix tapé dans le bloc « Son prix » (E8-04), et ce qui ne va pas dedans. */
  protected readonly saisiePrix = signal('');
  protected readonly erreurPrix = signal<string | null>(null);
  protected readonly texteReprise = texteRepriseCardmarket;

  /** Ouvre la saisie du prix d'une ligne, avec son prix vérifié s'il en a un. */
  protected basculerPrix(ligne: CollectionCard): void {
    this.saisiePrix.set(saisieInitiale(ligne));
    this.basculer({ ligne: ligne.id, champ: 'prix' });
  }

  protected saisirPrix(evenement: Event): void {
    this.saisiePrix.set((evenement.target as HTMLInputElement).value);
    this.erreurPrix.set(null);
  }

  /** Enregistre le prix vérifié d'une ligne, daté d'aujourd'hui. */
  protected validerPrix(ligne: CollectionCard, evenement: Event): void {
    evenement.preventDefault();
    const eur = lirePrixSaisi(this.saisiePrix(), PRIX_VERIFIE_MAX);
    if (eur === null) {
      this.erreurPrix.set('Écris un prix en euros, par exemple 12,50.');
      return;
    }
    this.fermer();
    if (ligne.verifiedPrice?.eur === eur) return;
    this.ecrire(() =>
      this.repository.modifier(ligne.id, { verifiedPrice: { eur, verifiedAt: new Date() } }),
    );
  }

  /** Retire le prix vérifié : la ligne reprend l'estimation de Cardmarket. */
  protected reprendrePrixCardmarket(ligne: CollectionCard): void {
    this.fermer();
    if (!ligne.verifiedPrice) return;
    this.ecrire(() => this.repository.modifier(ligne.id, { verifiedPrice: null }));
  }

  protected estOuverte(ligne: string, champ: Edition['champ']): boolean {
    const ouverte = this.edition();
    return ouverte?.ligne === ligne && ouverte.champ === champ;
  }

  protected fermer(): void {
    this.edition.set(null);
  }

  /** La quantité s'arrête à 1 : pour ne plus avoir une ligne, on la supprime. */
  protected changerQuantite(ligne: CollectionCard, delta: number): void {
    const quantity = ligne.quantity + delta;
    if (quantity < 1) return;
    this.ecrire(() => this.repository.modifier(ligne.id, { quantity }));
  }

  /** `null` : « Je ne sais pas », l'état est retiré. */
  protected choisirEtat(ligne: CollectionCard, condition: Condition | null): void {
    this.fermer();
    if ((ligne.condition ?? null) === condition) return;
    this.ecrire(() => this.repository.modifier(ligne.id, { condition }));
  }

  /**
   * Change la version d'une ligne, sur le même document (ADR 0036) : prix et historique
   * d'une ligne sœur de cette version, sinon prix lu sur TCGdex (inconnu hors ligne).
   */
  protected async choisirVersion(ligne: CollectionCard, variante: Variant): Promise<void> {
    const carte = this.carte();
    this.fermer();
    if (!carte || ligne.variant === variante || this.occupe()) return;
    this.occupe.set(true);
    this.erreur.set(null);
    try {
      const soeur = soeurDeVersion(carte.versions, variante, ligne.id);
      const lu = soeur?.estimatedPrice
        ? null
        : (await this.lirePrix(carte.id, variante)).estimation;
      await this.repository.changerVersion(ligne.id, changementVersion(variante, soeur, lu));
    } catch (e) {
      this.signaler(e);
    } finally {
      this.occupe.set(false);
    }
  }

  /**
   * Nouvelle ligne en un exemplaire, sans état. Elle reprend le prix d'une ligne de la même
   * version, sinon son prix est lu (ADR 0022) ; sans réseau, il sera relu plus tard.
   */
  protected async ajouterVersion(variante: Variant): Promise<void> {
    const carte = this.carte();
    this.fermer();
    if (!carte || this.occupe()) return;
    const [modele] = carte.versions;
    this.occupe.set(true);
    this.erreur.set(null);
    try {
      const soeur = soeurDeVersion(carte.versions, variante);
      // Les détails sont ceux de la carte : à défaut de TCGdex, ceux d'une ligne déjà là
      // (ADR 0034).
      const lecture = soeur?.estimatedPrice
        ? { estimation: null, details: null }
        : await this.lirePrix(carte.id, variante);
      const details = lecture.details ?? carte.versions.find((v) => v.details)?.details;
      await this.repository.creerLigne(
        avecPrixDeLaSoeur(
          {
            tcgdexId: carte.id,
            setId: modele.setId,
            localId: modele.localId,
            name: modele.name,
            imageUrl: carte.imageUrl,
            variant: variante,
            estimatedPrice: lecture.estimation,
            ...(details && { details }),
          },
          soeur,
        ),
      );
    } catch (e) {
      this.signaler(e);
    } finally {
      this.occupe.set(false);
    }
  }

  private lirePrix(tcgdexId: string, variante: Variant) {
    return this.prixEstime
      .lire(tcgdexId, variante)
      .catch(() => ({ estimation: null, details: null }));
  }

  protected demanderSuppression(version: CollectionCard): void {
    this.fermer();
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
