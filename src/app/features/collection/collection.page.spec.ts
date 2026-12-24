import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CollectionCard } from '../../data/cartes/collection-card.models';
import { CollectionRepository } from '../../data/cartes/collection-repository';
import { CollectionPage } from './collection.page';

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
        { provide: CollectionActiveService, useValue: { peutModifier } },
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
    const champ = el().querySelector<HTMLInputElement>('input[type="search"]')!;
    champ.value = 'evo';
    champ.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(noms()).toEqual(['Évoli']);
    expect(texte()).toContain('1 carte trouvée sur 3');

    champ.value = '25';
    champ.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(noms()).toEqual(['Pikachu']);

    champ.value = 'mewtwo';
    champ.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(noms()).toEqual([]);
    expect(texte()).toContain('Aucune carte ne correspond.');
  });

  /** Bouton dont le texte commence par `libelle` (le nombre de cartes suit dans un filtre). */
  const bouton = (libelle: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.replace(/\s+/g, ' ').trim().startsWith(libelle),
    )!;
  const toucher = (libelle: string) => {
    bouton(libelle).click();
    fixture.detectChanges();
  };

  it('garde filtres et tri repliés à l’arrivée', async () => {
    await recevoir(cartes);
    expect(bouton('Filtres').getAttribute('aria-expanded')).toBe('false');
    expect(bouton('Trier : Les plus chères').getAttribute('aria-expanded')).toBe('false');
    expect(el().querySelector('.volet__contenu')).toBeNull();
  });

  it('change de tri depuis son volet, qui se referme', async () => {
    await recevoir(cartes);
    toucher('Trier');
    expect(bouton('Trier').getAttribute('aria-expanded')).toBe('true');
    expect(bouton('Les plus chères').getAttribute('aria-pressed')).toBe('true');

    toucher('Les plus récentes');
    expect(noms()).toEqual(['Évoli', 'Pikachu', 'Dracaufeu-ex']);
    expect(el().querySelector('#volet-tri')).toBeNull();
    expect(bouton('Trier').textContent).toContain('Les plus récentes');

    toucher('Trier');
    expect(bouton('Les plus récentes').getAttribute('aria-pressed')).toBe('true');
    expect(bouton('Les plus chères').getAttribute('aria-pressed')).toBe('false');
    toucher('De A à Z');
    expect(noms()).toEqual(['Dracaufeu-ex', 'Évoli', 'Pikachu']);
  });

  it('n’ouvre qu’un volet à la fois', async () => {
    await recevoir(cartes);
    toucher('Filtres');
    toucher('Trier');
    expect(el().querySelector('#volet-filtres')).toBeNull();
    expect(el().querySelector('#volet-tri')).not.toBeNull();
    toucher('Trier');
    expect(el().querySelector('.volet__contenu')).toBeNull();
  });

  it('propose les types, versions et raretés de la collection, avec leur nombre', async () => {
    await recevoir(cartes);
    toucher('Filtres');
    const groupes = [...el().querySelectorAll('.volet__groupe')].map((g) =>
      g.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(groupes).toEqual([
      'Type Feu 1 Électrique 1',
      'Version Normale 2 Reverse 1',
      'Rareté Commune 1 Double rare 1',
    ]);
    expect(texte()).toContain('Une carte attend encore son type et sa rareté');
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
    expect(el().querySelector('.volet__nombre')?.textContent?.trim()).toBe('3');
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

  it('permet d’enlever les filtres une fois le volet refermé', async () => {
    await recevoir(cartes);
    toucher('Filtres');
    toucher('Double rare');
    expect(noms()).toEqual(['Dracaufeu-ex']);
    toucher('Voir les cartes');
    expect(el().querySelector('#volet-filtres')).toBeNull();

    toucher('Enlever les filtres');
    expect(noms()).toEqual(['Dracaufeu-ex', 'Pikachu', 'Évoli']);
    expect(el().querySelector('.l-cartes__effacer')).toBeNull();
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
    const champ = el().querySelector<HTMLInputElement>('input[type="search"]')!;
    champ.value = 'pika';
    champ.dispatchEvent(new Event('input'));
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
});
