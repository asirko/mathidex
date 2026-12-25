import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { AuthService } from '../../core/auth.service';
import { COMPTES_TEST, CompteTest, jetonTest } from './comptes-test';

/** Paramètre d'URL : compte fictif à connecter à l'ouverture de `/connexion`. */
export const PARAM_COMPTE_TEST = 'compteTest';

/**
 * Connexion de test sur les émulateurs (ADR 0040) : un bouton par compte fictif du seed,
 * sans la popup Google, et `/connexion?compteTest=<compte>` pour se connecter sans clic.
 * Importé seulement par `environments/connexion-test.development.ts` : jamais dans le
 * build de production. La page de connexion affiche le refus et redirige ensuite.
 */
@Component({
  selector: 'app-connexion-test',
  template: `
    <section class="panneau" aria-labelledby="titre-comptes-test">
      <strong id="titre-comptes-test">Comptes de test (émulateurs)</strong>
      @for (compte of comptes; track compte.id) {
        <button
          class="bouton bouton--second"
          type="button"
          [disabled]="enCours()"
          (click)="connecter(compte)"
        >
          {{ compte.nom }}
        </button>
      }
      @if (erreur(); as erreur) {
        <span class="discret" role="alert">{{ erreur }}</span>
      }
    </section>
  `,
  // Style local : rien de ce bloc ne doit arriver dans le CSS global de production.
  styles: `
    section {
      display: grid;
      gap: 8px;
      max-width: 380px;
      border: 2px dashed var(--texte-2);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnexionTestComponent {
  private readonly auth = inject(AuthService);

  protected readonly comptes = COMPTES_TEST;
  protected readonly enCours = signal(false);
  protected readonly erreur = signal<string | null>(null);

  constructor() {
    const id = inject(ActivatedRoute).snapshot.queryParamMap.get(PARAM_COMPTE_TEST);
    const compte = COMPTES_TEST.find((c) => c.id === id);
    if (compte) void this.connecter(compte);
  }

  protected async connecter(compte: CompteTest): Promise<void> {
    if (this.enCours()) return;
    this.enCours.set(true);
    this.erreur.set(null);
    try {
      await this.auth.seConnecterAvecJeton(jetonTest(compte));
    } catch (erreur) {
      this.erreur.set(`Connexion de test impossible : ${String((erreur as Error)?.message ?? erreur)}`);
    } finally {
      this.enCours.set(false);
    }
  }
}
