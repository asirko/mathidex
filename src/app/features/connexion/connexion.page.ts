import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import { Router } from '@angular/router';

import { urlDeRetour } from '../../core/auth.guards';
import { AuthService } from '../../core/auth.service';
import { CONNEXION_TEST } from '../../core/connexion-test';
import { MessageErreur, messageCompteNonAutorise, messageErreurConnexion } from './message-erreur';

/** Trois cartes en éventail, comme sur la maquette (images TCGdex, ADR 0011). */
const EVENTAIL = ['200', '173', '199'].map(
  (numero) => `https://assets.tcgdex.net/fr/sv/sv03.5/${numero}/low.webp`,
);

/**
 * Page de connexion (E4-02), hors coquille. Une fois connecté et autorisé, on revient à la
 * page demandée (`?retour=`), sinon à la collection. Un compte hors liste blanche est
 * déconnecté par `AuthService` et le message s'affiche ici (E4-03). Le style est global :
 * layout `l-connexion`, modules `eventail`, `marque` et `google` (ADR 0015).
 * Sur les émulateurs seulement, le bloc de connexion de test s'y ajoute (ADR 0040).
 */
@Component({
  selector: 'app-connexion-page',
  imports: [NgComponentOutlet],
  templateUrl: './connexion.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnexionPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** Paramètre `?retour=` de l'URL : la page à rouvrir après la connexion. */
  readonly retour = input<string>();

  protected readonly eventail = EVENTAIL;
  /** Connexion de test des émulateurs ; `null` en production (ADR 0040). */
  protected readonly connexionTest = inject(CONNEXION_TEST);
  protected readonly enCours = signal(false);
  private readonly erreurConnexion = signal<MessageErreur | null>(null);

  /** Erreur de la dernière tentative, sinon refus du compte (connexion ou session restaurée). */
  protected readonly erreur = computed<MessageErreur | null>(() => {
    const refus = this.auth.refus();
    return this.erreurConnexion() ?? (refus ? messageCompteNonAutorise(refus.email) : null);
  });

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
    this.erreurConnexion.set(null);
    try {
      // `false` = popup fermée (on ne dit rien) ou compte refusé (`auth.refus()`).
      await this.auth.seConnecter();
    } catch (erreur) {
      this.erreurConnexion.set(messageErreurConnexion(erreur));
    } finally {
      this.enCours.set(false);
    }
  }
}
