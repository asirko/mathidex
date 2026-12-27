import { Type, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CollectionCard } from '../../data/cartes/collection-card.models';
import { CollectionRepository } from '../../data/cartes/collection-repository';
import { TcgdexService } from '../../data/tcgdex/tcgdex.service';
import { PokedexPage } from './pokedex.page';
import { PokemonPage } from './pokemon.page';

function carte(tcgdexId: string, name: string, plus: Partial<CollectionCard> = {}): CollectionCard {
  const [setId, localId] = tcgdexId.split('-');
  return {
    id: `${tcgdexId}-${plus.variant ?? 'normal'}`,
    tcgdexId,
    setId,
    localId,
    name,
    imageUrl: `https://assets.tcgdex.net/fr/x/${setId}/${localId}`,
    variant: 'normal',
    quantity: 1,
    addedAt: new Date('2026-12-01'),
    estimatedPrice: null,
    priceHistory: [],
    ...plus,
  };
}

const CARTES = [
  carte('sv03.5-025', 'Pikachu', { quantity: 2 }),
  carte('sv03.5-025', 'Pikachu', { variant: 'reverse' }),
  carte('base1-58', 'Pikachu'),
  carte('sv03.5-006', 'Dracaufeu-ex'),
];
const SETS = [
  { id: 'base1', name: 'Set de Base', cardCount: { official: 102, total: 102 } },
  { id: 'sv03.5', name: '151', cardCount: { official: 165, total: 207 } },
];

async function rendre<T>(
  composant: Type<T>,
  {
    numero,
    getSets = () => Promise.resolve(SETS),
  }: { numero?: string; getSets?: () => Promise<unknown> } = {},
) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: CollectionActiveService, useValue: { active: signal({ id: 'demo' }) } },
      { provide: CollectionRepository, useValue: { cartes$: of(CARTES) } },
      { provide: TcgdexService, useValue: { getSets } },
    ],
  });
  const fixture = TestBed.createComponent(composant);
  if (numero) fixture.componentRef.setInput('numero', numero);
  await fixture.whenStable();
  await new Promise((r) => setTimeout(r));
  fixture.detectChanges();
  return { el: fixture.nativeElement as HTMLElement, fixture };
}

/** Texte sans aucun espace : les blocs voisins n'en ont pas toujours entre eux. */
const colle = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, '') ?? '';
const texte = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

describe('PokedexPage', () => {
  it("montre tous les Pokémon dans l'ordre, « ? » pour ceux qui manquent", async () => {
    const { el } = await rendre(PokedexPage);
    const cases = [...el.querySelectorAll('.l-pokedex__case')];
    expect(cases.length).toBeGreaterThanOrEqual(1025);
    expect(texte(cases[0].querySelector('.carte__visuel'))).toBe('?');
    expect(colle(cases[0])).toContain('Bulbizarren°0001');
    expect(cases[0].querySelector('a')).toBeNull();
    expect(texte(el.querySelector('.l-pokedex__progression .chiffre'))).toBe('2');
  });

  it("donne les séries et les exemplaires d'un Pokémon possédé", async () => {
    const { el } = await rendre(PokedexPage);
    const pikachu = el.querySelector('a[href="/pokedex/25"]');
    expect(colle(pikachu)).toBe('×4Pikachun°0025SetdeBase,151');
  });

  it('filtre ceux que j’ai et ceux qui manquent', async () => {
    const { el, fixture } = await rendre(PokedexPage);
    const puces = [...el.querySelectorAll<HTMLButtonElement>('.puce')];
    puces[1].click();
    fixture.detectChanges();
    expect([...el.querySelectorAll('.carte__nom')].map(texte)).toEqual(['Dracaufeu', 'Pikachu']);
    puces[2].click();
    fixture.detectChanges();
    expect(el.querySelectorAll('.l-pokedex__case a')).toHaveLength(0);
  });

  it('retrouve le filtre au retour sur la page (E6-13)', async () => {
    const { el } = await rendre(PokedexPage);
    el.querySelectorAll<HTMLButtonElement>('.puce')[1].click();
    const retour = TestBed.createComponent(PokedexPage);
    await retour.whenStable();
    const choisi = (retour.nativeElement as HTMLElement).querySelector('[aria-pressed="true"]');
    expect(texte(choisi)).toBe("Ceux que j'ai");
  });

  it('reste utilisable sans les noms de séries', async () => {
    const { el } = await rendre(PokedexPage, {
      getSets: () => Promise.reject(new Error('réseau')),
    });
    expect(texte(el.querySelector('a[href="/pokedex/25"]'))).toContain('base1, sv03.5');
  });
});

describe('PokemonPage', () => {
  it('range les cartes par série, avec leurs versions', async () => {
    const { el } = await rendre(PokemonPage, { numero: '25' });
    expect(texte(el.querySelector('.l-pokedex__resume'))).toBe(
      'n° 0025 · 2 cartes différentes dans 2 séries',
    );
    const sections = [...el.querySelectorAll('section')];
    expect(sections.map((s) => texte(s.querySelector('h2')))).toEqual(['Set de Base', '151']);
    const lien = sections[1].querySelector('a');
    expect(lien?.getAttribute('href')).toBe('/collection/sv03.5-025');
    expect(colle(lien)).toBe('×3Pikachun°025Normale,Reverse');
  });

  it('dit quand le Pokémon manque ou n’existe pas', async () => {
    expect(texte((await rendre(PokemonPage, { numero: '1' })).el)).toContain(
      "Tu ne l'as pas encore",
    );
    TestBed.resetTestingModule();
    expect(texte((await rendre(PokemonPage, { numero: '9999' })).el)).toContain('introuvable');
  });
});
