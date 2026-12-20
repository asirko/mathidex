import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { ThemeService } from '../../core/theme.service';

/** Titre affiché dans l'en-tête : `data.titre` de la route la plus profonde, sinon le logo. */
function titreDeLaRoute(route: ActivatedRouteSnapshot): string | null {
  let courante = route;
  while (courante.firstChild) courante = courante.firstChild;
  return (courante.data['titre'] as string | undefined) ?? null;
}

/**
 * Coquille de l'application (ADR 0011) : en-tête, contenu, navigation à 3 entrées.
 * La mise en page vient des styles globaux (`l-app`, modules `entete`, `nav`).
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
  protected readonly theme = inject(ThemeService);

  protected readonly titre = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => titreDeLaRoute(this.router.routerState.snapshot.root)),
    ),
    { initialValue: titreDeLaRoute(this.router.routerState.snapshot.root) },
  );
}
