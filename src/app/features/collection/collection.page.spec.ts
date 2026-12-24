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
  carte({ id: 'pika', name: 'Pikachu', localId: '025', estimatedPrice: estime(1.5), quantity: 3 }),
  carte({
    id: 'dracau',
    name: 'Dracaufeu-ex',
    localId: '199',
    variant: 'reverse',
    estimatedPrice: estime(10),
    verifiedPrice: { eur: 300, verifiedAt: new Date() },
    addedAt: new Date('2026-11-01'),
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

  it('change de tri avec les puces', async () => {
    await recevoir(cartes);
    const puce = (libelle: string) =>
      [...el().querySelectorAll<HTMLButtonElement>('.puce')].find(
        (b) => b.textContent?.trim() === libelle,
      )!;
    expect(puce('Les plus chères').getAttribute('aria-pressed')).toBe('true');

    puce('Les plus récentes').click();
    fixture.detectChanges();
    expect(noms()).toEqual(['Évoli', 'Pikachu', 'Dracaufeu-ex']);
    expect(puce('Les plus récentes').getAttribute('aria-pressed')).toBe('true');
    expect(puce('Les plus chères').getAttribute('aria-pressed')).toBe('false');

    puce('De A à Z').click();
    fixture.detectChanges();
    expect(noms()).toEqual(['Dracaufeu-ex', 'Évoli', 'Pikachu']);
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
