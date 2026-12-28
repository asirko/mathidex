import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CollectionCard } from '../../data/cartes/collection-card.models';
import { CollectionRepository } from '../../data/cartes/collection-repository';
import { TcgdexService } from '../../data/tcgdex/tcgdex.service';
import { CollectionPage, DELAI_RECHERCHE_MS } from './collection.page';

function carte(partiel: Partial<CollectionCard> & { id: string; name: string }): CollectionCard {
  return {
    tcgdexId: partiel.id,
    setId: 'sv03.5',
    localId: '001',
    imageUrl: `https://assets.tcgdex.net/fr/sv/sv03.5/${partiel.id}`,
    variant: 'normal',
    quantity: 1,
    addedAt: new Date('2026-12-01'),
    estimatedPrice: null,
    priceHistory: [],
    ...partiel,
  };
}

const estime = (eur: number) => ({ eur, source: 'cardmarket' as const, fetchedAt: new Date() });

const cartes: CollectionCard[] = [
  carte({
    id: 'pika',
    name: 'Pikachu',
    localId: '025',
    estimatedPrice: estime(1.5),
    quantity: 3,
    details: { category: 'Pokémon', rarity: 'Commune', types: ['Électrique'] },
  }),
  carte({
    id: 'dracau',
    name: 'Dracaufeu-ex',
    localId: '199',
    variant: 'reverse',
    estimatedPrice: estime(10),
    verifiedPrice: { eur: 300, verifiedAt: new Date() },
    addedAt: new Date('2026-11-01'),
    details: { category: 'Pokémon', rarity: 'Double rare', types: ['Feu'] },
  }),
  carte({ id: 'evoli', name: 'Évoli', localId: '133', addedAt: new Date('2026-12-10') }),
];

describe('CollectionPage', () => {
  let flux: Subject<CollectionCard[]>;
  let peutModifier: ReturnType<typeof signal<boolean>>;
  let fixture: ComponentFixture<CollectionPage>;

  beforeEach(() => {
    TestBed.resetTestingModule();
    flux = new Subject();
    peutModifier = signal(true);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CollectionRepository, useValue: { cartes$: flux } },
        {
          provide: CollectionActiveService,
          useValue: { peutModifier, active: () => ({ id: 'm', name: 'Mathis', role: 'owner' }) },
        },
        {
          provide: TcgdexService,
          useValue: { getSets: () => Promise.resolve([{ id: 'sv03.5', name: '151' }]) },
        },
      ],
    });
    fixture = TestBed.createComponent(CollectionPage);
    fixture.detectChanges();
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const texte = () => el().textContent?.replace(/\s+/g, ' ') ?? '';
  const noms = () =>
    [...el().querySelectorAll('.carte__nom')].map((n) => n.textContent?.trim());
  const sans = (t: string | null | undefined) => t?.replace(/\s/g, ' ');

  async function recevoir(liste: CollectionCard[]) {
    flux.next(liste);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('affiche le chargement, puis les cartes, les plus chères d’abord', async () => {
    expect(texte()).toContain('Chargement de tes cartes');
    await recevoir(cartes);
    expect(noms()).toEqual(['Dracaufeu-ex', 'Pikachu', 'Évoli']);
  });

  it('affiche le total, le prix vérifié primant sur l’estimation', async () => {
    await recevoir(cartes);
    expect(sans(el().querySelector('.l-cartes__total')?.textContent?.trim())).toBe('304,50 €');
    // Raccourci vers le Trésor (E9-08).
    const lien = el().querySelector('.l-cartes__total')?.closest('a');
    expect(lien?.getAttribute('href')).toBe('/tresor');
    expect(texte()).toContain('3 cartes différentes, 5 en tout');
    expect(texte()).toContain('1 carte sans prix connu, pas comptée.');
  });

  it('montre quantité, variante et prix de chaque carte', async () => {
    await recevoir(cartes);
    const [dracau, pika, evoli] = [...el().querySelectorAll('.carte')];
    expect(dracau.querySelector('.carte__variante')?.textContent?.trim()).toBe('Reverse');
    expect(sans(dracau.querySelector('.euros')?.textContent?.trim())).toBe('300,00 €');
    expect(dracau.querySelector('img')?.getAttribute('src')).toBe(
      'https://assets.tcgdex.net/fr/sv/sv03.5/dracau/low.webp',
    );
    expect(pika.querySelector('.carte__qte')?.textContent?.trim()).toBe('×3');
    expect(pika.querySelector('.carte__variante')).toBeNull();
    expect(evoli.textContent).toContain('Prix inconnu');
  });

  it('regroupe les versions d’une même carte dans une seule vignette', async () => {
    await recevoir([
      carte({ id: 'pika_normal', tcgdexId: 'pika', name: 'Pikachu', quantity: 2, estimatedPrice: estime(1) }),
      carte({ id: 'pika_reverse', tcgdexId: 'pika', name: 'Pikachu', variant: 'reverse', estimatedPrice: estime(4) }),
    ]);
    const vignettes = [...el().querySelectorAll('a.carte')];
    expect(vignettes).toHaveLength(1);
    expect(vignettes[0].getAttribute('href')).toBe('/collection/pika');
    expect(vignettes[0].querySelector('.carte__qte')?.textContent?.trim()).toBe('×3');
    expect(vignettes[0].querySelector('.carte__variante')?.textContent?.trim()).toBe('2 versions');
    expect(sans(vignettes[0].querySelector('.euros')?.textContent?.trim())).toBe('4,00 €');
    expect(texte()).toContain('1 carte différente, 3 en tout');
    expect(sans(el().querySelector('.l-cartes__total')?.textContent?.trim())).toBe('6,00 €');
  });

  it('ouvre la fiche d’une carte en la touchant', async () => {
    await recevoir(cartes);
    const liens = [...el().querySelectorAll('a.carte')].map((a) => a.getAttribute('href'));
    expect(liens).toEqual(['/collection/dracau', '/collection/pika', '/collection/evoli']);
  });

  it('cherche par nom sans accent, ou par numéro', async () => {
    await recevoir(cartes);
    await saisir('evo');
    expect(noms()).toEqual(['Évoli']);
    expect(texte()).toContain('1 carte trouvée sur 3');

    await saisir('25');
    expect(noms()).toEqual(['Pikachu']);

    await saisir('mewtwo');
    expect(noms()).toEqual([]);
    expect(texte()).toContain('Aucune carte ne correspond.');
  });

  it('attend une pause de frappe avant de chercher, mais revient tout de suite à tout', async () => {
    await recevoir(cartes);
    const champ = el().querySelector<HTMLInputElement>('input[type="search"]')!;
    champ.value = 'evo';
    champ.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(noms()).toHaveLength(3);
    await saisir('evo');
    expect(noms()).toEqual(['Évoli']);

    champ.value = '';
    champ.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(noms()).toHaveLength(3);
  });

  /** Tape `texte` dans la recherche et attend qu'elle s'applique. */
  async function saisir(texte: string): Promise<void> {
    const champ = el().querySelector<HTMLInputElement>('input[type="search"]')!;
    champ.value = texte;
    champ.dispatchEvent(new Event('input'));
    await new Promise((fin) => setTimeout(fin, DELAI_RECHERCHE_MS));
    fixture.detectChanges();
  }

  /** Bouton dont le texte commence par `libelle` (le nombre de cartes suit dans un filtre). */
  const bouton = (libelle: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.replace(/\s+/g, ' ').trim().startsWith(libelle),
    )!;
  const toucher = (libelle: string) => {
    bouton(libelle).click();
    fixture.detectChanges();
  };

  const boutonTri = () => el().querySelector<HTMLButtonElement>('[aria-controls="volet-tri"]')!;
  const ouvrirTri = () => {
    boutonTri().click();
    fixture.detectChanges();
  };
  /** Puce d'un tri, dans son volet. */
  const puceTri = (libelle: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('#volet-tri button')].find(
      (b) => b.textContent?.trim() === libelle,
    )!;
  const toucherTri = (libelle: string) => {
    puceTri(libelle).click();
    fixture.detectChanges();
  };
  const curseurs = () => [...el().querySelectorAll<HTMLInputElement>('input[type="range"]')];
  const glisser = (curseur: HTMLInputElement, cran: number) => {
    curseur.value = String(cran);
    curseur.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const puces = () =>
    [...el().querySelectorAll('.l-cartes__actifs .puce')].map((p) => sans(p.textContent?.trim()));

  it('garde filtres et tri repliés à l’arrivée', async () => {
    await recevoir(cartes);
    expect(bouton('Filtres').getAttribute('aria-expanded')).toBe('false');
    expect(boutonTri().getAttribute('aria-label')).toBe('Trier : Les plus chères');
    expect(boutonTri().getAttribute('aria-expanded')).toBe('false');
    expect(el().querySelector('.volet__contenu')).toBeNull();
  });

  it('met recherche, filtres et tri dans une seule barre', async () => {
    await recevoir(cartes);
    const barre = el().querySelector('.outils')!;
    expect(barre.querySelector('input[type="search"]')).not.toBeNull();
    expect(barre.querySelector('[aria-controls="volet-filtres"]')).not.toBeNull();
    expect(barre.querySelector('[aria-controls="volet-tri"]')).not.toBeNull();
  });

  it('change de tri depuis son volet, qui se referme', async () => {
    await recevoir(cartes);
    ouvrirTri();
    expect(boutonTri().getAttribute('aria-expanded')).toBe('true');
    expect(puceTri('Les plus chères').getAttribute('aria-pressed')).toBe('true');

    toucherTri('Les plus récentes');
    expect(noms()).toEqual(['Évoli', 'Pikachu', 'Dracaufeu-ex']);
    expect(el().querySelector('#volet-tri')).toBeNull();
    expect(boutonTri().textContent).toContain('Les plus récentes');

    ouvrirTri();
    expect(puceTri('Les plus récentes').getAttribute('aria-pressed')).toBe('true');
    expect(puceTri('Les plus chères').getAttribute('aria-pressed')).toBe('false');
    toucherTri('De A à Z');
    expect(noms()).toEqual(['Dracaufeu-ex', 'Évoli', 'Pikachu']);
  });

  it('trie dans les deux sens, et par quantité', async () => {
    await recevoir(cartes);
    ouvrirTri();
    const titres = [...el().querySelectorAll('#volet-tri legend')].map((l) => l.textContent?.trim());
    expect(titres).toEqual(['Prix', 'Date d’ajout', 'Nom', 'Quantité']);

    toucherTri('Les moins chères');
    // Évoli n'a pas de prix : à la fin dans les deux sens.
    expect(noms()).toEqual(['Pikachu', 'Dracaufeu-ex', 'Évoli']);
    ouvrirTri();
    toucherTri('De Z à A');
    expect(noms()).toEqual(['Pikachu', 'Évoli', 'Dracaufeu-ex']);
    ouvrirTri();
    toucherTri('Les plus nombreuses');
    expect(noms()).toEqual(['Pikachu', 'Dracaufeu-ex', 'Évoli']);
    expect(boutonTri().getAttribute('aria-label')).toBe('Trier : Les plus nombreuses');
  });

  it('n’ouvre qu’un volet à la fois', async () => {
    await recevoir(cartes);
    toucher('Filtres');
    ouvrirTri();
    expect(el().querySelector('#volet-filtres')).toBeNull();
    expect(el().querySelector('#volet-tri')).not.toBeNull();
    ouvrirTri();
    expect(el().querySelector('.volet__contenu')).toBeNull();
  });

  it('propose types, extensions, versions, raretés, prix et doubles, avec leur nombre', async () => {
    await recevoir(cartes);
    toucher('Filtres');
    const groupes = [...el().querySelectorAll('#volet-filtres .volet__groupe')].map((g) =>
      sans(g.textContent?.replace(/\s+/g, ' ').trim()),
    );
    expect(groupes).toEqual([
      'Type Feu 1 Électrique 1',
      'Extension',
      'Version Normale 2 Reverse 1',
      'Rareté Commune 1 Double rare 1',
      'PrixTous les prix0 €500 €',
      'Quantité En double 1',
    ]);
    expect(texte()).toContain('Une carte attend encore son type et sa rareté');
  });

  describe('filtre par extension', () => {
    const champ = () => el().querySelector<HTMLInputElement>('[role=combobox]')!;
    const suggestions = () =>
      [...el().querySelectorAll<HTMLElement>('[role=option]')].map((o) =>
        o.textContent?.replace(/\s+/g, ' ').trim(),
      );
    const puces = () =>
      [...el().querySelectorAll('.suggestions__choisies .puce')].map((p) => p.textContent?.trim());
    const cliquer = (cible: HTMLElement) => {
      cible.click();
      fixture.detectChanges();
    };
    const taper = (saisie: string) => {
      champ().value = saisie;
      champ().dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const touche = (key: string) => {
      champ().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      fixture.detectChanges();
    };

    beforeEach(async () => {
      await recevoir([
        ...cartes,
        carte({ id: 'dracau1', name: 'Dracaufeu', setId: 'base1' }),
        carte({ id: 'mew', name: 'Mew', setId: 'base2' }),
      ]);
      toucher('Filtres');
    });

    it('propose les extensions au toucher du champ, puis selon la frappe', () => {
      expect(suggestions()).toEqual([]);
      cliquer(champ());
      expect(suggestions()).toEqual(['151 3', 'base1 1', 'base2 1']);
      taper('BASE');
      expect(suggestions()).toEqual(['base1 1', 'base2 1']);
      taper('zzz');
      expect(texte()).toContain('Aucune extension trouvée.');
    });

    it('ajoute les extensions choisies en puces, qu’un toucher enlève', () => {
      cliquer(champ());
      cliquer(el().querySelector<HTMLElement>('[role=option]')!);
      expect(puces()).toEqual(['151']);
      expect(noms()).toEqual(['Dracaufeu-ex', 'Pikachu', 'Évoli']);
      // La liste reste ouverte, sans l'extension choisie.
      expect(suggestions()).toEqual(['base1 1', 'base2 1']);
      cliquer(el().querySelector<HTMLElement>('.suggestions__choisies .puce')!);
      expect(puces()).toEqual([]);
      expect(noms()).toHaveLength(5);
    });

    it('se pilote au clavier', () => {
      taper('base');
      touche('ArrowDown');
      touche('ArrowDown');
      expect(champ().getAttribute('aria-activedescendant')).toBe('suggestion-extension-1');
      touche('Enter');
      expect(noms()).toEqual(['Mew']);
      expect(champ().value).toBe('');
      taper('151');
      touche('Enter');
      expect(puces()).toEqual(['base2', '151']);
      touche('Escape');
      expect(suggestions()).toEqual([]);
    });

    it('se ferme au clic ailleurs', () => {
      taper('base');
      cliquer(el().querySelector<HTMLElement>('.volet__pied')!);
      expect(suggestions()).toEqual([]);
      expect(champ().value).toBe('');
    });
  });

  it('filtre les cartes en double', async () => {
    await recevoir(cartes);
    toucher('Filtres');
    toucher('En double');
    expect(noms()).toEqual(['Pikachu']);
    expect(bouton('Filtres').getAttribute('aria-label')).toBe('Filtres, 1 choisi');
  });

  it('filtre par plage de prix avec le double curseur', async () => {
    await recevoir(cartes);
    toucher('Filtres');
    const [debut, fin] = curseurs();
    // Crans : 0 · 0,50 · 1 · 2 · 5 · 10 · 20 · 50 · 100 · 200 · 500 €.
    glisser(debut, 2);
    expect(sans(el().querySelector('.plage__valeur')?.textContent?.trim())).toBe('À partir de 1 €');
    expect(noms()).toEqual(['Dracaufeu-ex', 'Pikachu']);
    expect(texte()).toContain('Les cartes sans prix connu ne sont pas montrées.');

    glisser(fin, 5);
    expect(sans(el().querySelector('.plage__valeur')?.textContent?.trim())).toBe('De 1 € à 10 €');
    expect(noms()).toEqual(['Pikachu']);

    // Le minimum ne passe pas au-dessus du maximum.
    glisser(debut, 8);
    expect(debut.value).toBe('5');
    expect(sans(el().querySelector('.plage__valeur')?.textContent?.trim())).toBe('De 10 € à 10 €');
    expect(noms()).toEqual([]);
  });

  it('filtre les cartes, compte les filtres choisis et la valeur des cartes trouvées', async () => {
    await recevoir(cartes);
    toucher('Filtres');
    toucher('Feu');
    expect(noms()).toEqual(['Dracaufeu-ex']);
    expect(bouton('Feu').getAttribute('aria-pressed')).toBe('true');
    expect(bouton('Filtres').getAttribute('aria-label')).toBe('Filtres, 1 choisi');
    expect(sans(texte())).toContain('1 carte trouvée sur 3, pour 300,00 €');

    toucher('Électrique');
    expect(noms()).toEqual(['Dracaufeu-ex', 'Pikachu']);

    toucher('Normale');
    expect(noms()).toEqual(['Pikachu']);
    expect(el().querySelector('.outils__nombre')?.textContent?.trim()).toBe('3');
  });

  it('dit quand aucune carte ne correspond, et efface les filtres', async () => {
    await recevoir(cartes);
    toucher('Filtres');
    toucher('Feu');
    toucher('Normale');
    expect(noms()).toEqual([]);
    expect(texte()).toContain('Aucune carte ne correspond.');

    toucher('Tout effacer');
    expect(noms()).toEqual(['Dracaufeu-ex', 'Pikachu', 'Évoli']);
    expect(bouton('Tout effacer').disabled).toBe(true);
  });

  it('montre les filtres choisis en puces sous la barre, pour les enlever d’un geste', async () => {
    await recevoir(cartes);
    toucher('Filtres');
    toucher('Double rare');
    el().querySelector<HTMLElement>('[role=combobox]')!.click();
    fixture.detectChanges();
    el().querySelector<HTMLElement>('[role=option]')!.click();
    fixture.detectChanges();
    // Volet ouvert : pas de puces, les filtres y sont déjà.
    expect(puces()).toEqual([]);
    toucher('Voir les cartes');
    expect(el().querySelector('#volet-filtres')).toBeNull();
    expect(puces()).toEqual(['151', 'Double rare']);
    expect(noms()).toEqual(['Dracaufeu-ex']);

    el().querySelector<HTMLButtonElement>('[aria-label="Enlever le filtre Double rare"]')!.click();
    fixture.detectChanges();
    expect(puces()).toEqual(['151']);
    expect(noms()).toEqual(['Dracaufeu-ex', 'Pikachu', 'Évoli']);
    expect(el().querySelector('.l-cartes__effacer')).toBeNull();
  });

  it('enlève tous les filtres depuis les puces', async () => {
    await recevoir(cartes);
    toucher('Filtres');
    toucher('Feu');
    toucher('En double');
    toucher('Voir les cartes');
    toucher('Tout enlever');
    expect(puces()).toEqual([]);
    expect(noms()).toEqual(['Dracaufeu-ex', 'Pikachu', 'Évoli']);
  });

  it('filtre les versions avant de les regrouper par carte (ADR 0032)', async () => {
    const feu = { category: 'Pokémon', rarity: 'Commune', types: ['Feu'] };
    const sala = { tcgdexId: 'sala', name: 'Salamèche', details: feu };
    await recevoir([
      carte({ ...sala, id: 'sala_normal', estimatedPrice: estime(0.2), quantity: 2 }),
      carte({ ...sala, id: 'sala_reverse', variant: 'reverse', estimatedPrice: estime(0.5) }),
    ]);
    toucher('Filtres');
    expect(bouton('Feu').textContent?.replace(/\s+/g, ' ').trim()).toBe('Feu 1');
    expect(el().querySelector('.carte__variante')?.textContent?.trim()).toBe('2 versions');

    toucher('Reverse');
    expect(noms()).toEqual(['Salamèche']);
    expect(el().querySelector('.carte__variante')?.textContent?.trim()).toBe('Reverse');
    expect(el().querySelector('.carte__qte')).toBeNull();
    expect(sans(texte())).toContain('1 carte trouvée sur 1, pour 0,50 €');
  });

  it('combine recherche et filtres', async () => {
    await recevoir(cartes);
    await saisir('pika');
    toucher('Filtres');
    toucher('Feu');
    expect(noms()).toEqual([]);
  });

  it('invite à scanner quand la collection est vide', async () => {
    await recevoir([]);
    expect(texte()).toContain('Aucune carte pour l');
    expect(el().querySelector('a[href="/scanner"]')).not.toBeNull();
  });

  it('ne propose pas de scanner à un lecteur', async () => {
    peutModifier.set(false);
    await recevoir([]);
    expect(el().querySelector('a[href="/scanner"]')).toBeNull();
  });

  it('signale une erreur de lecture et permet de réessayer', async () => {
    flux.error(new Error('permission-denied'));
    fixture.detectChanges();
    expect(el().querySelector('[role="alert"]')?.textContent).toContain(
      'Impossible de charger tes cartes',
    );

    flux = new Subject();
    (TestBed.inject(CollectionRepository) as { cartes$: unknown }).cartes$ = flux;
    el().querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
    fixture.detectChanges();
    expect(texte()).toContain('Chargement de tes cartes');
    await recevoir(cartes);
    expect(noms()).toHaveLength(3);
  });

  it('retrouve recherche, filtres et tri au retour sur la page (E6-13)', async () => {
    await recevoir(cartes);
    const boutons = () => [...el().querySelectorAll<HTMLButtonElement>('button')];
    const page = fixture.componentInstance as unknown as {
      basculerFiltre(cle: 'types', valeur: string): void;
      choisirTri(tri: { critere: 'nom'; sens: 'asc' }): void;
    };
    page.basculerFiltre('types', 'Feu');
    page.choisirTri({ critere: 'nom', sens: 'asc' });
    const champ = el().querySelector<HTMLInputElement>('input[type="search"]')!;
    champ.value = 'draca';
    champ.dispatchEvent(new Event('input'));
    // Page quittée avant la fin de la pause de frappe : la recherche compte quand même.
    fixture.destroy();

    fixture = TestBed.createComponent(CollectionPage);
    fixture.detectChanges();
    await recevoir(cartes);
    expect(el().querySelector<HTMLInputElement>('input[type="search"]')!.value).toBe('draca');
    expect(noms()).toEqual(['Dracaufeu-ex']);
    expect(boutons().map((b) => b.getAttribute('aria-label'))).toEqual(
      expect.arrayContaining(['Filtres, 1 choisi', expect.stringContaining('De A à Z')]),
    );
  });
});
