import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';

import { urlDeRetour } from '../../core/auth.guards';
import { AuthService } from '../../core/auth.service';
import { MessageErreur, messageErreurConnexion } from './message-erreur';

/** Trois cartes en éventail, comme sur la maquette (images TCGdex, ADR 0011). */
const EVENTAIL = ['200', '173', '199'].map(
  (numero) => `https://assets.tcgdex.net/fr/sv/sv03.5/${numero}/low.webp`,
);

/**
 * Page de connexion (E4-02), hors coquille. Une fois connecté, on revient à la page
 * demandée (`?retour=`), sinon à la collection. Le style est global : layout
 * `l-connexion`, modules `eventail`, `marque` et `google` (ADR 0015).
 */
@Component({
  selector: 'app-connexion-page',
  templateUrl: './connexion.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnexionPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** Paramètre `?retour=` de l'URL : la page à rouvrir après la connexion. */
  readonly retour = input<string>();

  protected readonly eventail = EVENTAIL;
  protected readonly enCours = signal(false);
  protected readonly erreur = signal<MessageErreur | null>(null);

  constructor() {
    // Connecté (par cette page ou un autre onglet) : direction la page demandée.
    effect(() => {
      if (this.auth.connecte()) {
        untracked(() => void this.router.navigateByUrl(urlDeRetour(this.retour())));
      }
    });
  }

  protected async seConnecter(): Promise<void> {
    if (this.enCours()) return;
    this.enCours.set(true);
    this.erreur.set(null);
    try {
      // `false` = popup fermée par l'utilisateur : on ne dit rien.
      await this.auth.seConnecter();
    } catch (erreur) {
      this.erreur.set(messageErreurConnexion(erreur));
    } finally {
      this.enCours.set(false);
    }
  }
}
