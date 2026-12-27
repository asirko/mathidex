import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  effect,
  afterNextRender,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { AdminService } from '../../core/admin.service';
import { URL_CONNEXION, parametresConnexion, versConnexion } from '../../core/auth.guards';
import { AuthService } from '../../core/auth.service';
import { URL_COLLECTIONS } from '../../core/collection-active.guard';
import { CollectionActiveService } from '../../core/collection-active.service';
import { ThemeService } from '../../core/theme.service';
import { MODE_DEVELOPPEMENT } from '../../core/mode-developpement';
import { initiale, nomUtilisateur } from '../../core/utilisateur';
import { APP_CACHE } from '../../data/cache/app-cache';
import { DELAI_MENAGE_MS, menageCache } from '../../data/cache/menage-cache';
import { TitreEnteteService } from './titre-entete.service';

/** En-tête d'après la route la plus profonde. */
interface EnteteRoute {
  /** `data.titre`, sinon le logo. */
  titre: string | null;
  /** `data.retour` : page où ramène le bouton « Retour », s'il y en a un. */
  retour: string | null;
}

function enteteDeLaRoute(route: ActivatedRouteSnapshot): EnteteRoute {
  let courante = route;
  while (courante.firstChild) courante = courante.firstChild;
  return {
    titre: (courante.data['titre'] as string | undefined) ?? null,
    retour: (courante.data['retour'] as string | undefined) ?? null,
  };
}

/**
 * Coquille de l'application (ADR 0011) : en-tête, contenu, navigation à 3 entrées.
 * Bandeau quand la collection ouverte n'est pas la sienne, bouton pour en changer et
 * « Scanner » masqué pour un lecteur (E4-06, ADR 0017). L'utilisateur, à droite de
 * l'en-tête, ouvre un menu : changer de collection, thème, administration, déconnexion.
 * La mise en page vient des styles globaux (`l-app`, modules `entete`, `nav`, `dialogue`).
 */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'clicDocument($event)',
    '(document:keydown.escape)': 'fermerMenu(true)',
  },
})
export class Shell {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);
  protected readonly collections = inject(CollectionActiveService);
  /** Super-admin : bouton « Administration » dans l'en-tête (E4-10). */
  protected readonly admin = inject(AdminService);
  private readonly developpement = inject(MODE_DEVELOPPEMENT);
  /** Banc d'essai OCR (E3-16, ADR 0033) : super-admin, ou application en développement. */
  protected readonly bancVisible = computed(() => this.developpement || this.admin.estAdmin());

  private readonly confirmation = viewChild.required<ElementRef<HTMLDialogElement>>('confirmation');
  private readonly boutonCompte = viewChild.required<ElementRef<HTMLButtonElement>>('boutonCompte');
  private readonly menuCompte = viewChild<ElementRef<HTMLElement>>('menuCompte');
  private readonly injecteur = inject(Injector);
  private deconnexionDemandee = false;

  /** Utilisateur affiché : nom Google, sinon e-mail. */
  protected readonly nom = computed(() => nomUtilisateur(this.auth.utilisateur()));
  protected readonly email = computed(() => this.auth.utilisateur()?.email ?? null);
  protected readonly initiale = computed(() => initiale(this.nom()));
  protected readonly menuOuvert = signal(false);

  private readonly titrePage = inject(TitreEnteteService).titre;
  private readonly entete = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => enteteDeLaRoute(this.router.routerState.snapshot.root)),
    ),
    { initialValue: enteteDeLaRoute(this.router.routerState.snapshot.root) },
  );
  /** Titre fixé par la page, sinon celui de la route, sinon le logo. */
  protected readonly titre = computed(() => this.titrePage() ?? this.entete().titre);
  protected readonly retour = computed(() => this.entete().retour);

  constructor() {
    // Prix estimés de la collection ouverte, au plus une fois par jour (E8-03). Chargé à
    // part : TCGdex et son cache n'ont pas à peser sur le premier affichage.
    const injector = inject(Injector);
    import('../../data/prix/rafraichissement-prix.service')
      .then((m) => injector.get(m.RafraichissementPrixService).demarrer())
      .catch(() => undefined);
    // Cache TCGdex : entrées périmées depuis plus de 30 jours, effacées en arrière-plan.
    const cache = inject(APP_CACHE);
    setTimeout(() => void menageCache(cache), DELAI_MENAGE_MS);

    // Lignes supprimées depuis plus de 30 jours, effacées par le propriétaire (ADR 0049).
    import('../../data/cartes/purge-suppressions.service')
      .then((m) => injector.get(m.PurgeSuppressionsService).demarrer())
      .catch(() => undefined);

    // Un document `admins/{uid}` : une lecture par utilisateur, retentée après une erreur.
    effect(() => {
      if (this.auth.connecte()) untracked(() => void this.admin.verifier());
    });

    // Collection retenue dont on n'est plus membre, vue en relisant la liste en arrière-plan
    // (ADR 0038) : direction le choix de la collection, en gardant la page.
    effect(() => {
      if (this.collections.etat() !== 'pret' || this.collections.active() !== null) return;
      untracked(() => void this.router.navigate([URL_COLLECTIONS], {
        queryParams: parametresConnexion(this.router.url),
      }));
    });

    // Plus connecté : déconnexion demandée ici, ou session fermée ailleurs (autre onglet,
    // compte supprimé). Dans le second cas, on garde la page pour y revenir.
    effect(() => {
      if (!this.auth.pret() || this.auth.connecte()) return;
      untracked(() => {
        const cible = this.deconnexionDemandee
          ? URL_CONNEXION
          : versConnexion(this.router, this.router.url);
        void this.router.navigateByUrl(cible);
      });
    });
  }

  protected basculerMenu(): void {
    if (this.menuOuvert()) {
      this.fermerMenu();
      return;
    }
    this.menuOuvert.set(true);
    // Focus sur la première action, une fois le menu affiché.
    afterNextRender(() => this.elementsMenu()[0]?.focus(), { injector: this.injecteur });
  }

  /** Ferme le menu ; `rendreFocus` le remet sur le bouton (Échap). */
  protected fermerMenu(rendreFocus = false): void {
    if (!this.menuOuvert()) return;
    this.menuOuvert.set(false);
    if (rendreFocus) this.boutonCompte().nativeElement.focus();
  }

  /** Un clic hors du bouton et du menu le ferme. */
  protected clicDocument(evenement: MouseEvent): void {
    const cible = evenement.target as Node | null;
    if (!cible || !this.menuOuvert()) return;
    if (this.boutonCompte().nativeElement.contains(cible)) return;
    if (this.menuCompte()?.nativeElement.contains(cible)) return;
    this.fermerMenu();
  }

  /** Flèches haut/bas, Début et Fin : déplacement entre les actions du menu. */
  protected naviguerMenu(evenement: KeyboardEvent): void {
    const elements = this.elementsMenu();
    if (elements.length === 0) return;
    const actuel = elements.indexOf(document.activeElement as HTMLElement);
    const cible = {
      ArrowDown: (actuel + 1) % elements.length,
      ArrowUp: (actuel - 1 + elements.length) % elements.length,
      Home: 0,
      End: elements.length - 1,
    }[evenement.key];
    if (cible === undefined) return;
    evenement.preventDefault();
    elements[cible].focus();
  }

  protected basculerTheme(): void {
    this.theme.basculer();
  }

  /** « Mes collections » (ADR 0045) : ouvrir, renommer, quitter ou supprimer une collection. */
  protected mesCollections(): void {
    this.fermerMenu();
    void this.router.navigate([URL_COLLECTIONS], {
      queryParams: parametresConnexion(this.router.url),
    });
  }

  protected demanderDeconnexion(): void {
    this.fermerMenu();
    this.confirmation().nativeElement.showModal();
  }

  private elementsMenu(): HTMLElement[] {
    const menu = this.menuCompte()?.nativeElement;
    return menu ? [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')] : [];
  }

  protected annulerDeconnexion(): void {
    this.confirmation().nativeElement.close();
  }

  protected async seDeconnecter(): Promise<void> {
    this.deconnexionDemandee = true;
    this.confirmation().nativeElement.close();
    this.collections.oublier();
    await this.auth.seDeconnecter(URL_CONNEXION);
  }
}
