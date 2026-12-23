import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { IndexedCard } from '../scan/matching/card-index';
import { RechercheManuelle } from './recherche-manuelle';

/**
 * Page de mise au point de la recherche manuelle (E7-03), en attendant qu'elle soit branchée
 * au scan (E7-02) et à l'ajout en collection (E7-05) : montre la carte choisie.
 */
@Component({
  selector: 'app-recherche-page',
  imports: [RechercheManuelle, RouterLink],
  template: `
    <header class="entete">
      <a class="bouton-icone" routerLink="/" aria-label="Retour">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      </a>
      <h1 class="entete__titre">Chercher une carte</h1>
    </header>
    <main class="recherche-page__contenu">
      @if (choisie(); as carte) {
        <p class="panneau recherche-page__choisie" role="status">
          Carte choisie : <strong>{{ carte.name }}</strong>
          <span class="discret">({{ carte.id }})</span>
        </p>
      }
      <app-recherche-manuelle (carteChoisie)="choisie.set($event)" />
    </main>
  `,
  styles: `
    .recherche-page__contenu {
      padding: 0 calc(var(--esp) * 2) calc(var(--esp) * 3);
    }
    .recherche-page__choisie {
      margin: 0 0 calc(var(--esp) * 1.5);
    }
    @media (min-width: 600px) {
      .recherche-page__contenu {
        padding: 0 calc(var(--esp) * 3) calc(var(--esp) * 4);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecherchePage {
  protected readonly choisie = signal<IndexedCard | null>(null);
}
