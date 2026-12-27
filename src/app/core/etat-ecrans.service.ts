import {
  DestroyRef,
  ElementRef,
  Injectable,
  Signal,
  WritableSignal,
  afterRenderEffect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { filter } from 'rxjs';

import { CollectionActiveService } from './collection-active.service';

/**
 * Choix faits sur un écran (filtres, tri, recherche, défilement), retrouvés quand on y
 * revient (E6-13, ADR 0050). Gardés en mémoire, par collection : ils survivent à la
 * navigation, pas à la fermeture de l'application ni à une déconnexion (qui recharge la page).
 */
@Injectable({ providedIn: 'root' })
export class EtatEcransService {
  private readonly collections = inject(CollectionActiveService);
  private readonly etats = new Map<string, WritableSignal<unknown>>();

  /**
   * Le signal gardé sous `cle` pour la collection ouverte, créé avec `defaut` la première
   * fois. L'écran s'en sert comme d'un signal ordinaire : rien à enregistrer en le quittant.
   */
  etat<T>(cle: string, defaut: T): WritableSignal<T> {
    const complete = `${untracked(this.collections.active)?.id ?? ''}/${cle}`;
    let etat = this.etats.get(complete) as WritableSignal<T> | undefined;
    if (!etat) {
      etat = signal(defaut);
      this.etats.set(complete, etat as WritableSignal<unknown>);
    }
    return etat;
  }
}

/**
 * Garde le défilement de la zone de contenu et le remet au retour, une fois l'écran rempli
 * (`pret`) ; en haut à la première visite. À appeler dans le constructeur d'une page.
 * `ailleurs` : vrai si la page choisit elle-même où défiler à l'arrivée.
 */
export function garderDefilement(
  cle: () => string,
  pret: Signal<boolean>,
  ailleurs: () => boolean = () => false,
): void {
  const etats = inject(EtatEcransService);
  const hote = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const destruction = inject(DestroyRef);
  const router = inject(Router);
  let branche = false;

  afterRenderEffect(() => {
    if (branche || !pret()) return;
    branche = true;
    untracked(() => {
      const zone = hote.closest<HTMLElement>('.l-app__contenu');
      if (!zone) return;
      const position = etats.etat(`${cle()}.defilement`, 0);
      if (!ailleurs()) zone.scrollTop = position();
      // Lue au départ, page encore affichée : l'événement `scroll` peut arriver trop tard.
      router.events
        .pipe(
          filter((e) => e instanceof NavigationStart),
          takeUntilDestroyed(destruction),
        )
        .subscribe(() => position.set(zone.scrollTop));
    });
  });
}
