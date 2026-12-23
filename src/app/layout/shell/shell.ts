import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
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
 * « Scanner » masqué pour un lecteur (E4-06, ADR 0017).
 * La mise en page vient des styles globaux (`l-app`, modules `entete`, `nav`, `dialogue`).
 */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Shell {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);
  protected readonly collections = inject(CollectionActiveService);
  /** Super-admin : bouton « Administration » dans l'en-tête (E4-10). */
  protected readonly admin = inject(AdminService);

  private readonly confirmation = viewChild.required<ElementRef<HTMLDialogElement>>('confirmation');
  private deconnexionDemandee = false;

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

    // Un document `admins/{uid}` : une lecture par utilisateur, retentée après une erreur.
    effect(() => {
      if (this.auth.connecte()) untracked(() => void this.admin.verifier());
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

  protected changerDeCollection(): void {
    void this.router.navigate([URL_COLLECTIONS], {
      queryParams: parametresConnexion(this.router.url),
    });
  }

  protected demanderDeconnexion(): void {
    this.confirmation().nativeElement.showModal();
  }

  protected annulerDeconnexion(): void {
    this.confirmation().nativeElement.close();
  }

  protected async seDeconnecter(): Promise<void> {
    this.deconnexionDemandee = true;
    this.confirmation().nativeElement.close();
    this.collections.oublier();
    await this.auth.seDeconnecter();
  }
}
