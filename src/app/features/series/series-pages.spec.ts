import { Type, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CollectionCard } from '../../data/cartes/collection-card.models';
import { TcgdexSet } from '../../data/tcgdex/tcgdex.models';
import { SeriePage } from './serie.page';
import { SeriesDonnees } from './series-donnees';
import { SeriesPage } from './series.page';

function carte(localId: string): CollectionCard {
  return {
    id: `x-${localId}`,
    tcgdexId: `sv03.5-${localId}`,
    setId: 'sv03.5',
    localId,
    name: `Nom ${localId}`,
    imageUrl: `https://assets.tcgdex.net/fr/sv/sv03.5/${localId}`,
    variant: 'normal',
    quantity: 1,
    addedAt: new Date('2026-12-01'),
    estimatedPrice: null,
    priceHistory: [],
  };
}

/** 151 réduite : 3 officielles, 2 spéciales (004 et 005). */
const extension: TcgdexSet = {
  id: 'sv03.5',
  name: '151',
  cardCount: { official: 3, total: 5 },
  serie: { id: 'sv', name: 'Écarlate et Violet' },
  cards: ['001', '002', '003', '004', '005'].map((localId) => ({
    id: `sv03.5-${localId}`,
    localId,
    name: `Nom ${localId}`,
  })),
};

async function rendre<T>(composant: Type<T>, cartes: CollectionCard[]) {
  preparer(cartes);
  return ouvrir(composant);
}

function preparer(cartes: CollectionCard[]) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: CollectionActiveService, useValue: { peutModifier: signal(true), active: () => ({ id: 'm' }) } },
      {
        provide: SeriesDonnees,
        useValue: {
          cartes$: new BehaviorSubject(cartes),
          extension: () => Promise.resolve(extension),
          blocs: () =>
            Promise.resolve([{ id: 'sv', nom: 'Écarlate et Violet', extensions: [extension] }]),
        },
      },
    ],
  });
}

/** Ouvre la page ; rappelée, elle simule un retour dans la même session. */
async function ouvrir<T>(composant: Type<T>, id = 'sv03.5') {
  const fixture = TestBed.createComponent(composant);
  if (composant === (SeriePage as Type<unknown>)) fixture.componentRef.setInput('id', id);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const texte = (el: Element | null) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

describe('SeriePage, raccourci vers le Trésor (E9-08)', () => {
  it('mène de la valeur de la série au Trésor, découpé par série', async () => {
    const page = await rendre(SeriePage, [carte('001')]);
    const lien = page.querySelector('a.l-serie__valeur');
    expect(lien?.getAttribute('href')).toBe('/tresor?par=serie');
  });
});

describe('SeriePage, cartes spéciales (ADR 0041)', () => {
  it('montre toutes les spéciales, manquantes comprises, avec leur compteur', async () => {
    const page = await rendre(SeriePage, [carte('001'), carte('005')]);
    const lignes = [...page.querySelectorAll('.l-serie__ligne')].map((l) => texte(l).replace(/\s+/g, ''));
    expect(lignes).toEqual(['Cartes1/3Ilt\'enmanque2', 'Cartesspéciales1/2Ilt\'enmanque1']);
    const speciales = page.querySelectorAll('[aria-label="Cartes spéciales"] .carte');
    expect(speciales).toHaveLength(2);
    expect(speciales[0].classList).toContain('carte--manquante');
  });

  it('compte les spéciales dans « Il me manque » et filtre les deux grilles', async () => {
    const page = await rendre(SeriePage, [carte('001'), carte('005')]);
    const bouton = [...page.querySelectorAll('button')].find((b) => b.textContent?.includes('Il me manque'));
    expect(texte(bouton!)).toBe('Il me manque (3)');
    bouton!.click();
    await new Promise((r) => setTimeout(r));
    const speciales = page.querySelectorAll('[aria-label="Cartes spéciales"] .carte');
    expect([...speciales].map((e) => texte(e.querySelector('.carte__pied')))).toEqual(['004']);
  });

  it('félicite quand tout est réuni, même les spéciales', async () => {
    const page = await rendre(SeriePage, ['001', '002', '003', '004', '005'].map(carte));
    expect(page.textContent).toContain('Tout réuni, même les cartes spéciales : bravo !');
  });
});

describe('SeriesPage, cartes spéciales (ADR 0041)', () => {
  it('montre les cartes et les spéciales au même format', async () => {
    const page = await rendre(SeriesPage, [carte('001'), carte('004')]);
    const lignes = [...page.querySelectorAll('.serie__ligne')].map((l) => texte(l).replace(/\s+/g, ''));
    expect(lignes).toEqual(['Cartes1/3', 'Cartesspéciales1/2']);
  });
});

describe('Retour sur les pages Séries (E6-13)', () => {
  const choisi = (page: HTMLElement) => texte(page.querySelector('.puce[aria-pressed="true"]'));
  const toucher = (page: HTMLElement, libelle: string) =>
    [...page.querySelectorAll<HTMLElement>('.puce')].find((b) => texte(b).includes(libelle))!.click();

  it('retrouve « Toutes » dans la liste des séries', async () => {
    preparer([carte('001')]);
    const page = await ouvrir(SeriesPage);
    const avant = choisi(page);
    toucher(page, 'Toutes');
    const retour = await ouvrir(SeriesPage);
    expect(choisi(retour)).not.toBe(avant);
    expect(choisi(retour)).toContain('Toutes');
  });

  it('retrouve le filtre de chaque série, sans le donner aux autres', async () => {
    preparer([carte('001')]);
    toucher(await ouvrir(SeriePage), 'Il me manque');
    expect(choisi(await ouvrir(SeriePage))).toContain('Il me manque');
    expect(choisi(await ouvrir(SeriePage, 'sv01'))).toBe('Toutes');
  });
});
