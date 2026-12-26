import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { formaterEuros } from '../../collection/collection-vue';
import {
  BarreHorizontale,
  Format,
  geometrieBarresHorizontales,
  HAUTEUR_LIGNE,
} from './graphiques-geometrie';
import { libelleBarres, SANS_DONNEES } from './graphiques-libelles';

/**
 * Barres horizontales (E9-04, ADR 0047) : libellé, barre, valeur écrite à droite ; chaque
 * barre peut prendre sa couleur du thème (couleurs de rareté…). Pas d'infobulle.
 */
@Component({
  selector: 'app-barres-horizontales',
  template: `
    @let g = geometrie();
    <svg
      class="graphique"
      [attr.viewBox]="'0 0 ' + g.largeur + ' ' + (g.hauteur || hauteurVide)"
      role="img"
      [attr.aria-label]="libelle()"
    >
      @for (b of g.barres; track $index) {
        <text
          class="graphique__texte"
          text-anchor="end"
          dominant-baseline="middle"
          [attr.x]="g.xBarres - 10"
          [attr.y]="b.milieu"
        >
          {{ b.libelle }}
        </text>
        <rect
          class="graphique__barre"
          [style.fill]="b.couleur"
          [attr.x]="g.xBarres"
          [attr.y]="b.y"
          [attr.width]="b.largeur"
          [attr.height]="g.epaisseur"
        />
        <text
          class="graphique__valeur"
          dominant-baseline="middle"
          [attr.x]="b.xValeur"
          [attr.y]="b.milieu"
        >
          {{ b.texteValeur }}
        </text>
      } @empty {
        <text
          class="graphique__vide"
          text-anchor="middle"
          dominant-baseline="middle"
          [attr.x]="g.largeur / 2"
          [attr.y]="hauteurVide / 2"
        >
          {{ sansDonnees }}
        </text>
      }
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BarresHorizontalesComponent {
  /** Ce que montrent les barres, repris dans le libellé accessible. */
  readonly titre = input.required<string>();
  readonly barres = input.required<readonly BarreHorizontale[]>();
  /** Écriture des valeurs : des euros par défaut, `formaterNombre` pour compter. */
  readonly format = input<Format>(formaterEuros);

  protected readonly sansDonnees = SANS_DONNEES;
  protected readonly hauteurVide = HAUTEUR_LIGNE * 2;
  protected readonly geometrie = computed(() =>
    geometrieBarresHorizontales(this.barres(), this.format()),
  );
  protected readonly libelle = computed(() =>
    libelleBarres(this.titre(), this.barres(), this.format()),
  );
}
