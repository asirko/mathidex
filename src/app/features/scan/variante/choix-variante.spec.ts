import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TcgdexCard, TcgdexVariants } from '../../../data/tcgdex/tcgdex.models';
import { TcgdexService } from '../../../data/tcgdex/tcgdex.service';
import { IndexedCard } from '../matching/card-index';
import { CarteEtVariante, ChoixVariante } from './choix-variante';

const dracaufeu: IndexedCard = {
  id: 'base1-4',
  setId: 'base1',
  localId: '4',
  name: 'Dracaufeu',
  image: 'https://assets.tcgdex.net/fr/base/base1/4',
  key: 'dracaufeu',
  head: 'dracaufeu',
  number: '4',
};

function fiche(variants: TcgdexVariants | undefined): TcgdexCard {
  return {
    id: 'base1-4',
    localId: '4',
    name: 'Dracaufeu',
    types: [],
    dexIds: [6],
    set: { id: 'base1', name: 'Set de Base', cardCount: { total: 102, official: 102 } },
    ...(variants ? { variants } : {}),
  };
}

describe('ChoixVariante', () => {
  let fixture: ComponentFixture<ChoixVariante>;
  let el: HTMLElement;
  let choisies: CarteEtVariante[];
  let retours: number;

  async function ouvrir(getCard: () => Promise<TcgdexCard | undefined>): Promise<void> {
    TestBed.configureTestingModule({
      providers: [{ provide: TcgdexService, useValue: { getCard } }],
    });
    fixture = TestBed.createComponent(ChoixVariante);
    fixture.componentRef.setInput('carte', dracaufeu);
    choisies = [];
    retours = 0;
    fixture.componentInstance.choisie.subscribe((c) => choisies.push(c));
    fixture.componentInstance.changerDeCarte.subscribe(() => retours++);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texte = () => el.textContent?.replace(/\s+/g, ' ') ?? '';
  const puces = () => [...el.querySelectorAll<HTMLButtonElement>('.choix-variante__puce')];
  const libelles = () => puces().map((p) => p.textContent?.trim());
  const enfoncee = () => puces().find((p) => p.getAttribute('aria-pressed') === 'true');
  const caseEdition = () => el.querySelector<HTMLInputElement>('input[type="checkbox"]');
  const bouton = (libelle: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes(libelle),
    )!;

  beforeEach(() => TestBed.resetTestingModule());

  it('montre la carte et seulement les versions connues de TCGdex, la holo d’avance', async () => {
    await ouvrir(async () =>
      fiche({ normal: false, reverse: true, holo: true, firstEdition: true }),
    );
    expect(texte()).toContain('Quelle version ?');
    expect(texte()).toContain('Dracaufeu');
    expect(texte()).toContain('Set de Base, 4/102');
    expect(el.querySelector<HTMLImageElement>('.carte__visuel img')?.src).toBe(
      'https://assets.tcgdex.net/fr/base/base1/4/high.webp',
    );
    expect(libelles()).toEqual(['Reverse', 'Holo']);
    expect(enfoncee()?.textContent?.trim()).toBe('Holo');
    expect(caseEdition()?.checked).toBe(false);
  });

  it('émet la finition touchée', async () => {
    await ouvrir(async () => fiche({ normal: true, reverse: true, holo: false, firstEdition: false }));
    expect(enfoncee()?.textContent?.trim()).toBe('Normale');
    expect(caseEdition()).toBeNull();

    puces()[1].click();
    fixture.detectChanges();
    expect(enfoncee()?.textContent?.trim()).toBe('Reverse');

    bouton('C’est celle-ci').click();
    expect(choisies.map(({ carte, variant }) => [carte.id, variant])).toEqual([
      ['base1-4', 'reverse'],
    ]);
    expect(choisies[0].fiche?.set.name).toBe('Set de Base');
  });

  it('émet « Édition 1 » quand la case est cochée', async () => {
    await ouvrir(async () => fiche({ normal: false, reverse: false, holo: true, firstEdition: true }));
    const coche = caseEdition()!;
    coche.click();
    fixture.detectChanges();
    expect(coche.checked).toBe(true);
    bouton('C’est celle-ci').click();
    expect(choisies[0].variant).toBe('firstEdition');
  });

  it('propose tout quand la fiche TCGdex est injoignable', async () => {
    await ouvrir(async () => {
      throw new Error('hors ligne');
    });
    expect(libelles()).toEqual(['Normale', 'Reverse', 'Holo']);
    expect(enfoncee()?.textContent?.trim()).toBe('Normale');
    expect(caseEdition()).not.toBeNull();
    bouton('C’est celle-ci').click();
    expect(choisies[0]).toEqual({ carte: dracaufeu, variant: 'normal', fiche: undefined });
  });

  it('propose tout quand TCGdex ne donne pas les versions', async () => {
    await ouvrir(async () => fiche(undefined));
    expect(libelles()).toEqual(['Normale', 'Reverse', 'Holo']);
  });

  it('attend la fiche avant de proposer les versions', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: TcgdexService, useValue: { getCard: () => new Promise<never>(() => undefined) } }],
    });
    fixture = TestBed.createComponent(ChoixVariante);
    fixture.componentRef.setInput('carte', dracaufeu);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    expect(texte()).toContain('Je regarde les versions de cette carte');
    expect(puces().length).toBe(0);
  });

  it('revient au choix de la carte', async () => {
    await ouvrir(async () => fiche(undefined));
    bouton('Changer de carte').click();
    expect(retours).toBe(1);
  });
});
