import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { BarresHorizontalesComponent } from './barres-horizontales.component';
import { BarresVerticalesComponent } from './barres-verticales.component';
import { CourbeComponent } from './courbe.component';
import { formaterNombre } from './graphiques-libelles';

/** Espaces insécables d'Intl remplacées, pour comparer des textes lisibles. */
const net = (s: string | null | undefined) => (s ?? '').replace(/[\u202f\u00a0]/g, ' ');

function rendre<T>(composant: Type<T>, entrees: Record<string, unknown>): HTMLElement {
  const fixture = TestBed.createComponent(composant);
  for (const [nom, valeur] of Object.entries(entrees)) {
    fixture.componentRef.setInput(nom, valeur);
  }
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const svg = (el: HTMLElement) => el.querySelector('svg')!;
const textes = (el: HTMLElement, classe: string) =>
  [...el.querySelectorAll(`.${classe}`)].map((t) => net(t.textContent).trim());

describe('CourbeComponent', () => {
  const points = [
    { date: new Date(2027, 0, 4), valeur: 20 },
    { date: new Date(2027, 1, 1), valeur: 60 },
    { date: new Date(2027, 2, 1), valeur: 100 },
  ];

  it('trace la ligne, l’aire, le dernier point, les graduations et les mois', () => {
    const el = rendre(CourbeComponent, { titre: 'Ton trésor', points });
    expect(svg(el).getAttribute('role')).toBe('img');
    expect(net(svg(el).getAttribute('aria-label'))).toBe(
      'Ton trésor : de 20,00 € le 4 janvier 2027 à 100,00 € le 1 mars 2027',
    );
    expect(el.querySelector('.graphique__ligne')!.getAttribute('d')).toMatch(/^M/);
    expect(el.querySelector('.graphique__aire')!.getAttribute('d')).toMatch(/Z$/);
    expect(el.querySelectorAll('.graphique__point')).toHaveLength(1);
    expect(textes(el, 'graphique__texte')).toEqual([
      '0 €',
      '25 €',
      '50 €',
      '75 €',
      '100 €',
      'févr.',
      'mars',
    ]);
  });

  it('dit qu’il n’y a pas encore de données', () => {
    const el = rendre(CourbeComponent, { titre: 'Ton trésor', points: [] });
    expect(textes(el, 'graphique__vide')).toEqual(['Pas encore de données']);
    expect(svg(el).getAttribute('aria-label')).toBe('Ton trésor : pas encore de données');
    expect(el.querySelector('.graphique__point')).toBeNull();
  });

  it('marque une seule valeur sans tracer de ligne', () => {
    const el = rendre(CourbeComponent, {
      titre: 'Ton trésor',
      points: [{ date: new Date(2027, 4, 12), valeur: 8 }],
    });
    expect(el.querySelector('.graphique__ligne')).toBeNull();
    expect(el.querySelectorAll('.graphique__point')).toHaveLength(1);
    expect(net(svg(el).getAttribute('aria-label'))).toBe('Ton trésor : 8,00 € le 12 mai 2027');
  });

  it('tient des valeurs nulles sur la ligne de base', () => {
    const el = rendre(CourbeComponent, {
      titre: 'Ton trésor',
      points: [
        { date: new Date(2027, 0, 1), valeur: 0 },
        { date: new Date(2027, 0, 8), valeur: 0 },
      ],
    });
    const point = el.querySelector('.graphique__point')!;
    const zero = el.querySelector('.graphique__grille')!;
    expect(point.getAttribute('cy')).toBe(zero.getAttribute('y1'));
    expect(textes(el, 'graphique__texte').slice(0, 2)).toEqual(['0 €', '1 €']);
  });
});

describe('BarresVerticalesComponent', () => {
  const barres = [
    { libelle: '< 1 €', valeur: 40 },
    { libelle: '1 à 5 €', valeur: 20 },
    { libelle: '≥ 20 €', valeur: 3, enAvant: true },
  ];

  it('écrit la valeur au-dessus de chaque barre et met une barre en avant', () => {
    const el = rendre(BarresVerticalesComponent, {
      titre: 'Combien valent tes cartes',
      barres,
      format: formaterNombre,
    });
    expect(el.querySelectorAll('.graphique__barre')).toHaveLength(3);
    expect(el.querySelectorAll('.graphique__barre--en-avant')).toHaveLength(1);
    expect(textes(el, 'graphique__valeur')).toEqual(['40', '20', '3']);
    expect(textes(el, 'graphique__texte')).toEqual(['< 1 €', '1 à 5 €', '≥ 20 €']);
    expect(svg(el).getAttribute('role')).toBe('img');
    expect(net(svg(el).getAttribute('aria-label'))).toBe(
      'Combien valent tes cartes : < 1 € 40, 1 à 5 € 20, ≥ 20 € 3',
    );
  });

  it('écrit des euros par défaut', () => {
    const el = rendre(BarresVerticalesComponent, {
      titre: 'Valeur',
      barres: [{ libelle: 'A', valeur: 12.5 }],
    });
    expect(textes(el, 'graphique__valeur')).toEqual(['12,50 €']);
  });

  it('dit qu’il n’y a pas encore de données', () => {
    const el = rendre(BarresVerticalesComponent, { titre: 'Valeur', barres: [] });
    expect(textes(el, 'graphique__vide')).toEqual(['Pas encore de données']);
    expect(el.querySelector('.graphique__base')).toBeNull();
  });

  it('dessine des barres plates pour des valeurs nulles', () => {
    const el = rendre(BarresVerticalesComponent, {
      titre: 'Valeur',
      barres: [
        { libelle: 'A', valeur: 0 },
        { libelle: 'B', valeur: 0 },
      ],
    });
    const hauteurs = [...el.querySelectorAll('.graphique__barre')].map((b) =>
      b.getAttribute('height'),
    );
    expect(hauteurs).toEqual(['0', '0']);
    expect(textes(el, 'graphique__valeur')).toEqual(['0,00 €', '0,00 €']);
  });
});

describe('BarresHorizontalesComponent', () => {
  const barres = [
    { libelle: 'Rare', valeur: 48.2, couleur: 'var(--rarete-rare)' },
    { libelle: 'Commune', valeur: 6 },
  ];

  it('écrit libellé, barre et valeur, avec la couleur de chaque barre', () => {
    const el = rendre(BarresHorizontalesComponent, { titre: 'Valeur par rareté', barres });
    const rects = [...el.querySelectorAll<SVGRectElement>('.graphique__barre')];
    expect(rects).toHaveLength(2);
    expect(rects[0].style.fill).toBe('var(--rarete-rare)');
    expect(rects[1].style.fill).toBe('');
    expect(Number(rects[0].getAttribute('width'))).toBeGreaterThan(
      Number(rects[1].getAttribute('width')),
    );
    expect(textes(el, 'graphique__texte')).toEqual(['Rare', 'Commune']);
    expect(textes(el, 'graphique__valeur')).toEqual(['48,20 €', '6,00 €']);
    expect(net(svg(el).getAttribute('aria-label'))).toBe(
      'Valeur par rareté : Rare 48,20 €, Commune 6,00 €',
    );
  });

  it('dit qu’il n’y a pas encore de données', () => {
    const el = rendre(BarresHorizontalesComponent, { titre: 'Valeur', barres: [] });
    expect(textes(el, 'graphique__vide')).toEqual(['Pas encore de données']);
    expect(svg(el).getAttribute('viewBox')).toBe('0 0 480 72');
  });

  it('montre une seule barre sur toute la place', () => {
    const el = rendre(BarresHorizontalesComponent, {
      titre: 'Valeur',
      barres: [{ libelle: 'Rare', valeur: 5 }],
    });
    expect(el.querySelectorAll('.graphique__barre')).toHaveLength(1);
    expect(svg(el).getAttribute('viewBox')).toBe('0 0 480 36');
  });

  it('laisse vide la barre d’une valeur nulle', () => {
    const el = rendre(BarresHorizontalesComponent, {
      titre: 'Valeur',
      barres: [
        { libelle: 'Rare', valeur: 0 },
        { libelle: 'Commune', valeur: 0 },
      ],
    });
    const largeurs = [...el.querySelectorAll('.graphique__barre')].map((b) =>
      b.getAttribute('width'),
    );
    expect(largeurs).toEqual(['0', '0']);
  });
});
