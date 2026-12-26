import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { geometrieCourbe, PointDate } from './graphiques-geometrie';
import { libelleCourbe, SANS_DONNEES } from './graphiques-libelles';

/**
 * Courbe d'une valeur en euros dans le temps (E9-04, ADR 0047) : aire légère sous la ligne,
 * dernier point marqué, graduations de l'axe des valeurs et mois en abscisse. Reçoit des
 * points déjà calculés (52 au plus) ; pas d'infobulle, le libellé dit les valeurs.
 */
@Component({
  selector: 'app-courbe',
  template: `
    @let g = geometrie();
    <svg
      class="graphique"
      [attr.viewBox]="'0 0 ' + g.largeur + ' ' + g.hauteur"
      role="img"
      [attr.aria-label]="libelle()"
    >
      @if (g.dernier) {
        @for (t of g.graduations; track t.valeur) {
          <line
            class="graphique__grille"
            [attr.x1]="g.gauche"
            [attr.x2]="g.droite"
            [attr.y1]="t.y"
            [attr.y2]="t.y"
          />
          <text
            class="graphique__texte"
            text-anchor="end"
            dominant-baseline="middle"
            [attr.x]="g.gauche - 8"
            [attr.y]="t.y"
          >
            {{ t.texte }}
          </text>
        }
        @for (m of g.mois; track m.x) {
          <text
            class="graphique__texte"
            text-anchor="middle"
            [attr.x]="m.x"
            [attr.y]="g.hauteur - 8"
          >
            {{ m.texte }}
          </text>
        }
        @if (g.aire) {
          <path class="graphique__aire" [attr.d]="g.aire" />
          <path class="graphique__ligne" [attr.d]="g.ligne" />
        }
        <circle class="graphique__point" r="6" [attr.cx]="g.dernier.x" [attr.cy]="g.dernier.y" />
      } @else {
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
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourbeComponent {
  /** Ce que montre la courbe, repris dans le libellé accessible. */
  readonly titre = input.required<string>();
  readonly points = input.required<readonly PointDate[]>();

  protected readonly sansDonnees = SANS_DONNEES;
  protected readonly geometrie = computed(() => geometrieCourbe(this.points()));
  protected readonly libelle = computed(() => libelleCourbe(this.titre(), this.points()));
}
