import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CollectionCard } from '../../../data/cartes/collection-card.models';
import { CollectionRepository } from '../../../data/cartes/collection-repository';
import { TcgdexCard, TcgdexVariants } from '../../../data/tcgdex/tcgdex.models';
import { TcgdexService } from '../../../data/tcgdex/tcgdex.service';
import { IndexedCard } from '../matching/card-index';
import { CarteEtExemplaires, ChoixVariante } from './choix-variante';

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

const toutes: TcgdexVariants = { normal: true, reverse: true, holo: true, firstEdition: true };

describe('ChoixVariante', () => {
  let fixture: ComponentFixture<ChoixVariante>;
  let el: HTMLElement;
  let choisies: CarteEtExemplaires[];
  let retours: number;

  function fournir(
    getCard: () => Promise<TcgdexCard | undefined>,
    lignesDeCarte: () => Promise<CollectionCard[]>,
  ): void {
    TestBed.configureTestingModule({
      providers: [
        { provide: TcgdexService, useValue: { getCard } },
        { provide: CollectionRepository, useValue: { lignesDeCarte } },
      ],
    });
  }

  async function ouvrir(
    getCard: () => Promise<TcgdexCard | undefined>,
    lignesDeCarte: () => Promise<CollectionCard[]> = async () => [],
  ): Promise<void> {
    fournir(getCard, lignesDeCarte);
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
  const lignes = () => [...el.querySelectorAll<HTMLElement>('.exemplaires__ligne')];
  const libelles = () => lignes().map((l) => l.querySelector('strong')?.textContent?.trim());
  const nombres = () => lignes().map((l) => l.querySelector('output')?.textContent?.trim());
  const deja = () =>
    lignes().map((l) => l.querySelector('.exemplaires__deja')?.textContent?.trim() ?? '');
  /** Touche − ou + sur la ligne d'une version. */
  function toucher(version: string, signe: '−' | '+'): void {
    const ligne = lignes()[libelles().indexOf(version)];
    [...ligne.querySelectorAll('button')].find((b) => b.textContent?.trim() === signe)!.click();
    fixture.detectChanges();
  }
  const bouton = (libelle: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes(libelle),
    )!;

  beforeEach(() => TestBed.resetTestingModule());

  it('montre une ligne par version connue de TCGdex, un exemplaire de la holo d’avance', async () => {
    await ouvrir(async () =>
      fiche({ normal: false, reverse: true, holo: true, firstEdition: true }),
    );
    expect(texte()).toContain('Combien en ajouter ?');
    expect(texte()).toContain('Dracaufeu');
    expect(texte()).toContain('Set de Base, 4/102');
    expect(el.querySelector<HTMLImageElement>('.carte__visuel img')?.src).toBe(
      'https://assets.tcgdex.net/fr/base/base1/4/high.webp',
    );
    expect(libelles()).toEqual(['Reverse', 'Holo', 'Édition 1']);
    expect(nombres()).toEqual(['0', '1', '0']);
  });

  it('ajoute une carte seule en un toucher', async () => {
    await ouvrir(async () => fiche({ normal: true, reverse: true, holo: false, firstEdition: false }));
    bouton('Ajouter la carte').click();
    expect(choisies.map(({ carte, exemplaires }) => [carte.id, exemplaires])).toEqual([
      ['base1-4', [{ variant: 'normal', quantite: 1 }]],
    ]);
    expect(choisies[0].fiche?.set.name).toBe('Set de Base');
  });

  it('émet plusieurs exemplaires dans plusieurs versions', async () => {
    await ouvrir(async () => fiche({ normal: true, reverse: true, holo: false, firstEdition: false }));
    toucher('Normale', '+');
    toucher('Normale', '+');
    toucher('Reverse', '+');
    expect(nombres()).toEqual(['3', '1']);
    bouton('Ajouter 4 cartes').click();
    expect(choisies[0].exemplaires).toEqual([
      { variant: 'normal', quantite: 3 },
      { variant: 'reverse', quantite: 1 },
    ]);
  });

  it('laisse choisir une version que TCGdex ne connaît pas (ADR 0054)', async () => {
    await ouvrir(async () =>
      fiche({ normal: true, reverse: false, holo: false, firstEdition: false }),
    );
    toucher('Normale', '+');
    bouton('Ma version n’est pas là').click();
    fixture.detectChanges();
    expect(libelles()).toEqual(['Normale', 'Reverse', 'Holo', 'Édition 1']);
    // Les compteurs déjà réglés restent.
    expect(nombres()).toEqual(['2', '0', '0', '0']);
    expect(bouton('Ma version n’est pas là')).toBeUndefined();

    toucher('Reverse', '+');
    bouton('Ajouter 3 cartes').click();
    expect(choisies[0].exemplaires).toEqual([
      { variant: 'normal', quantite: 2 },
      { variant: 'reverse', quantite: 1 },
    ]);
  });

  it('ne valide pas sans aucun exemplaire', async () => {
    await ouvrir(async () => fiche({ ...toutes, reverse: false }));
    toucher('Normale', '−');
    expect(bouton('Ajouter la carte').disabled).toBe(true);
    bouton('Ajouter la carte').click();
    expect(choisies).toEqual([]);
  });

  it('dit combien l’enfant en a déjà dans chaque version', async () => {
    await ouvrir(
      async () => fiche({ normal: true, reverse: true, holo: false, firstEdition: false }),
      async () =>
        [
          { variant: 'normal', quantity: 2 },
          { variant: 'normal', quantity: 1 },
        ] as CollectionCard[],
    );
    expect(deja()).toEqual(['Déjà ×3', '—']);
  });

  it('laisse ajouter quand la collection est illisible', async () => {
    await ouvrir(
      async () => fiche(toutes),
      async () => {
        throw new Error('hors ligne');
      },
    );
    expect(deja()).toEqual(['', '', '', '']);
    bouton('Ajouter la carte').click();
    expect(choisies).toHaveLength(1);
  });

  it('propose tout quand la fiche TCGdex est injoignable ou sans versions', async () => {
    await ouvrir(async () => {
      throw new Error('hors ligne');
    });
    expect(libelles()).toEqual(['Normale', 'Reverse', 'Holo', 'Édition 1']);
    bouton('Ajouter la carte').click();
    expect(choisies[0]).toEqual({
      carte: dracaufeu,
      exemplaires: [{ variant: 'normal', quantite: 1 }],
      fiche: undefined,
    });
  });

  it('attend la fiche avant de proposer les versions', async () => {
    fournir(
      () => new Promise<never>(() => undefined),
      async () => [],
    );
    fixture = TestBed.createComponent(ChoixVariante);
    fixture.componentRef.setInput('carte', dracaufeu);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    expect(texte()).toContain('Je regarde les versions de cette carte');
    expect(lignes().length).toBe(0);
  });

  it('revient au choix de la carte', async () => {
    await ouvrir(async () => fiche(undefined));
    bouton('Changer de carte').click();
    expect(retours).toBe(1);
  });
});
