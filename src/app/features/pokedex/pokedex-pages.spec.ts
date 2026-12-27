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
import { cartesDuPokemon, chiffresPokemon } from './pokedex-vue';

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
/** Index TCGdex : Pikachu existe aussi dans Jungle ; un Dresseur et TCG Pocket à écarter. */
const INDEX = [
  { id: 'base1-58', localId: '58', name: 'Pikachu' },
  {
    id: 'base2-60',
    localId: '60',
    name: 'Pikachu',
    image: 'https://assets.tcgdex.net/fr/base/base2/60',
  },
  { id: 'sv03.5-025', localId: '025', name: 'Pikachu' },
  { id: 'sv03.5-173', localId: '173', name: 'Pikachu' },
  { id: 'base2-99', localId: '99', name: 'Poupée Pikachu' },
  { id: 'A1-094', localId: '094', name: 'Pikachu' },
  { id: 'sv03.5-001', localId: '001', name: 'Bulbizarre' },
];
const SETS = [
  { id: 'base1', name: 'Set de Base', cardCount: { official: 102, total: 102 } },
  { id: 'base2', name: 'Jungle', cardCount: { official: 64, total: 64 } },
  { id: 'sv03.5', name: '151', cardCount: { official: 165, total: 207 } },
];

interface Options {
  numero?: string;
  getSets?: () => Promise<unknown>;
  getCardIndex?: () => Promise<unknown>;
}

async function rendre<T>(
  composant: Type<T>,
  {
    numero,
    getSets = () => Promise.resolve(SETS),
    getCardIndex = () => Promise.resolve(INDEX),
  }: Options = {},
) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: CollectionActiveService, useValue: { active: signal({ id: 'demo' }) } },
      { provide: CollectionRepository, useValue: { cartes$: of(CARTES) } },
      {
        provide: TcgdexService,
        useValue: {
          getSets,
          getCardIndex,
          getTrainerIds: () => Promise.resolve(['base2-99']),
          getSerieSets: () => Promise.resolve([{ id: 'A1' }]),
        },
      },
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
    expect(cases[0].querySelector('a')?.getAttribute('href')).toBe('/pokedex/1');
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
    expect(el.querySelectorAll('.l-pokedex__case .carte:not(.carte--manquante)')).toHaveLength(0);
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
  const noms = (el: HTMLElement) =>
    [...el.querySelectorAll('.l-pokedex__case')].map(
      (c) =>
        `${[...c.querySelectorAll('.l-pokedex__ligne')].map((l) => texte(l)).join(' ')}` +
        (c.querySelector('a') ? '' : ' (manque)'),
    );
  const toucher = (el: HTMLElement, libelle: string) =>
    [...el.querySelectorAll<HTMLElement>('.puce')].find((b) => texte(b).includes(libelle))!.click();

  it('montre toutes les cartes qui existent, par série, sans Dresseur ni TCG Pocket', async () => {
    const { el } = await rendre(PokemonPage, { numero: '25' });
    expect(noms(el)).toEqual([
      'Set de Base n° 58',
      'Jungle n° 60 : tu ne l’as pas encore (manque)',
      '151 n° 025',
      '151 n° 173 : tu ne l’as pas encore (manque)',
    ]);
    const lien = el.querySelector('a[href="/collection/sv03.5-025"]');
    expect(texte(lien?.querySelector('.carte__variante'))).toBe('Normale, Reverse');
    // Manquante : son image en gris si TCGdex l'a, sinon « ? ».
    expect(el.querySelectorAll('.carte--grisee')).toHaveLength(1);
    expect(el.querySelectorAll('.grille .carte--manquante')).toHaveLength(1);
  });

  it('résume en tête : cartes, exemplaires, séries, valeur', async () => {
    const { el } = await rendre(PokemonPage, { numero: '25' });
    expect(colle(el.querySelector('.l-pokedex__total'))).toBe('2/4cartes');
    expect([...el.querySelectorAll('.l-pokedex__tuile')].map(colle)).toEqual([
      'Exemplaires4',
      'Séries2/3',
      'Valeur—',
      'Lapluschère—',
    ]);
  });

  it('filtre les manquantes et les possédées', async () => {
    const { el, fixture } = await rendre(PokemonPage, { numero: '25' });
    toucher(el, 'Il me manque (2)');
    fixture.detectChanges();
    expect(noms(el).every((n) => n.includes('manque'))).toBe(true);
    toucher(el, "Celles que j'ai");
    fixture.detectChanges();
    expect(noms(el)).toEqual(['Set de Base n° 58', '151 n° 025']);
  });

  it('garde les cartes de la collection si la liste complète est illisible', async () => {
    const { el } = await rendre(PokemonPage, {
      numero: '25',
      getCardIndex: () => Promise.reject(new Error('réseau')),
    });
    expect(noms(el)).toEqual(['Set de Base n° 58', '151 n° 025']);
    expect(colle(el.querySelector('.l-pokedex__total'))).toBe('2cartes');
    expect(texte(el.querySelector('[role="alert"]'))).toContain('Impossible de savoir');
  });

  it("montre les cartes d'un Pokémon que l'on n'a pas, et refuse un numéro inconnu", async () => {
    const { el } = await rendre(PokemonPage, { numero: '1' });
    expect(noms(el)).toEqual(['151 n° 001 : tu ne l’as pas encore (manque)']);
    TestBed.resetTestingModule();
    expect(texte((await rendre(PokemonPage, { numero: '9999' })).el)).toContain('introuvable');
  });
});

describe('chiffresPokemon', () => {
  const prix = (eur: number) => ({ eur, source: 'cardmarket' as const, fetchedAt: new Date() });
  const chiffres = (lignes: CollectionCard[]) =>
    chiffresPokemon(lignes, cartesDuPokemon(lignes, [], new Map()));

  it('additionne la valeur des exemplaires et garde le prix unitaire le plus haut', () => {
    const k = chiffres([
      carte('base1-58', 'Pikachu', { quantity: 3, estimatedPrice: prix(2) }),
      carte('sv03.5-025', 'Pikachu', { estimatedPrice: prix(5) }),
    ]);
    expect(k.valeur?.replace(/\s/g, ' ')).toBe('11,00 €');
    expect(k.plusChere?.replace(/\s/g, ' ')).toBe('5,00 €');
    expect(k.cartes.complete).toBe(true);
  });

  it('signale une valeur approximative (ADR 0053)', () => {
    const k = chiffres([
      carte('base1-58', 'Pikachu', { variant: 'firstEdition', estimatedPrice: prix(100) }),
    ]);
    expect(k.valeur).toMatch(/^≈/);
    expect(k.plusChere).toMatch(/^≈/);
  });
});
