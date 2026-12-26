import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { formaterEuros } from '../../collection/collection-vue';
import { BarreVerticale, Format, geometrieBarresVerticales } from './graphiques-geometrie';
import { libelleBarres, SANS_DONNEES } from './graphiques-libelles';

/**
 * Barres verticales (E9-04, ADR 0047) : une barre par catégorie (8 au plus), sa valeur écrite
 * au-dessus, la catégorie dessous ; une barre `enAvant` passe en or. Pas d'infobulle.
 */
@Component({
  selector: 'app-barres-verticales',
  template: `
    @let g = geometrie();
    <svg
      class="graphique"
      [attr.viewBox]="'0 0 ' + g.largeur + ' ' + g.hauteur"
      role="img"
      [attr.aria-label]="libelle()"
    >
      @for (b of g.barres; track $index) {
        <rect
          class="graphique__barre"
          [class.graphique__barre--en-avant]="b.enAvant"
          [attr.x]="b.x"
          [attr.y]="b.y"
          [attr.width]="b.largeur"
          [attr.height]="b.hauteur"
        />
        <text
          class="graphique__valeur"
          [class.graphique__valeur--en-avant]="b.enAvant"
          text-anchor="middle"
          [attr.x]="b.centre"
          [attr.y]="b.y - 8"
        >
          {{ b.texteValeur }}
        </text>
        <text
          class="graphique__texte"
          text-anchor="middle"
          [attr.x]="b.centre"
          [attr.y]="g.hauteur - 8"
        >
          {{ b.libelle }}
        </text>
      } @empty {
        <text
          class="graphique__vide"
          text-anchor="middle"
          dominant-baseline="middle"
          [attr.x]="g.largeur / 2"
          [attr.y]="g.hauteur / 2"
        >
          {{ sansDonnees }}
        </text>
      }
      @if (g.barres.length) {
        <line
          class="graphique__base"
          x1="0"
          [attr.x2]="g.largeur"
          [attr.y1]="g.base"
          [attr.y2]="g.base"
        />
      }
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BarresVerticalesComponent {
  /** Ce que montrent les barres, repris dans le libellé accessible. */
  readonly titre = input.required<string>();
  readonly barres = input.required<readonly BarreVerticale[]>();
  /** Écriture des valeurs : des euros par défaut, `formaterNombre` pour compter. */
  readonly format = input<Format>(formaterEuros);

  protected readonly sansDonnees = SANS_DONNEES;
  protected readonly geometrie = computed(() =>
    geometrieBarresVerticales(this.barres(), this.format()),
  );
  protected readonly libelle = computed(() =>
    libelleBarres(this.titre(), this.barres(), this.format()),
  );
}
