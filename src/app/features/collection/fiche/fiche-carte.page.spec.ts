import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';

import { CollectionActiveService } from '../../../core/collection-active.service';
import { CollectionCard } from '../../../data/cartes/collection-card.models';
import { CollectionRepository, EcritureRefusee } from '../../../data/cartes/collection-repository';
import { PrixEstimeService } from '../../../data/prix/prix-estime.service';
import { TcgdexService } from '../../../data/tcgdex/tcgdex.service';
import { TitreEnteteService } from '../../../layout/shell/titre-entete.service';
import { FicheCartePage } from './fiche-carte.page';

const ajout = new Date(2026, 11, 15);

function carte(partiel: Partial<CollectionCard> = {}): CollectionCard {
  return {
    id: 'sv03.5-199_holo',
    tcgdexId: 'sv03.5-199',
    setId: 'sv03.5',
    localId: '199',
    name: 'Dracaufeu-ex',
    imageUrl: 'https://assets.tcgdex.net/fr/sv/sv03.5/199',
    variant: 'holo',
    quantity: 1,
    addedAt: ajout,
    estimatedPrice: { eur: 312.43, source: 'cardmarket', fetchedAt: ajout },
    priceHistory: [],
    ...partiel,
  };
}

const pikachu = carte({
  id: 'sv03.5-025_normal',
  tcgdexId: 'sv03.5-025',
  localId: '025',
  name: 'Pikachu',
  variant: 'normal',
  estimatedPrice: { eur: 0.5, source: 'cardmarket', fetchedAt: ajout },
});

describe('FicheCartePage', () => {
  let flux: Subject<CollectionCard[]>;
  let peutModifier: ReturnType<typeof signal<boolean>>;
  let repository: {
    cartes$: Subject<CollectionCard[]>;
    modifier: ReturnType<typeof vi.fn>;
    ajouter: ReturnType<typeof vi.fn>;
    supprimer: ReturnType<typeof vi.fn>;
  };
  let lire: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<FicheCartePage>;
  let navigateByUrl: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    TestBed.resetTestingModule();
    flux = new Subject();
    peutModifier = signal(true);
    repository = {
      cartes$: flux,
      modifier: vi.fn(async () => undefined),
      ajouter: vi.fn(async () => ({ statut: 'ajoutee', id: 'sv03.5-199_reverse' })),
      supprimer: vi.fn(async () => undefined),
    };
    lire = vi.fn(async () => ({ estimation: null, details: null }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CollectionRepository, useValue: repository },
        { provide: CollectionActiveService, useValue: { peutModifier } },
        { provide: PrixEstimeService, useValue: { lire } },
        {
          provide: TcgdexService,
          useValue: {
            getCard: async () => ({
              set: { id: 'sv03.5', name: '151', cardCount: { total: 207, official: 165 } },
              rarity: 'Illustration spéciale rare',
              variants: { normal: false, reverse: true, holo: true, firstEdition: false },
            }),
          },
        },
      ],
    });
    // jsdom n'implémente pas les dialogues modaux.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.open = false;
    };
    const router = TestBed.inject(Router);
    navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(FicheCartePage);
    fixture.componentRef.setInput('id', 'sv03.5-199_holo');
    fixture.detectChanges();
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const texte = () => el().textContent?.replace(/\s+/g, ' ') ?? '';
  const bouton = (libelle: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.getAttribute('aria-label') === libelle || b.textContent?.trim() === libelle,
    );

  async function recevoir(liste: CollectionCard[]) {
    flux.next(liste);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('affiche la carte, son prix, son extension et son rang, avec son nom en titre', async () => {
    expect(texte()).toContain('Chargement de la carte');
    await recevoir([pikachu, carte()]);

    expect(TestBed.inject(TitreEnteteService).titre()).toBe('Dracaufeu-ex');
    expect(texte().replace(/\s/g, ' ')).toContain('312,43 €');
    expect(texte()).toContain('Prix moyen sur Cardmarket, relevé le 15 décembre');
    const identite = [...el().querySelectorAll('.l-fiche__identite > *')].map((e) =>
      e.textContent?.trim(),
    );
    expect(identite).toEqual(['151', 'n° 199/165', 'Illustration spéciale rare']);
    expect(texte()).toContain('15 décembre 2026');
    expect(texte()).toContain('la plus chère');
    expect(el().querySelector('img')?.getAttribute('src')).toBe(
      'https://assets.tcgdex.net/fr/sv/sv03.5/199/high.webp',
    );
  });

  it('remet le titre de l’en-tête en partant', async () => {
    await recevoir([carte()]);
    fixture.destroy();
    expect(TestBed.inject(TitreEnteteService).titre()).toBeNull();
  });

  it('montre la fiche à un lecteur, sans boutons de modification', async () => {
    peutModifier.set(false);
    await recevoir([carte({ quantity: 2, condition: 'nearMint' })]);
    expect(el().querySelector('.compteur')).toBeNull();
    expect(el().querySelector('.puce')).toBeNull();
    expect(bouton('Retirer de ma collection')).toBeUndefined();
    expect(texte()).toContain('×2');
    expect(texte()).toContain('Quasi neuve');
  });

  it('change la quantité, sans descendre sous 1', async () => {
    await recevoir([carte()]);
    expect(bouton('En retirer un en Holo')?.disabled).toBe(true);
    bouton('En ajouter un en Holo')?.click();
    expect(repository.modifier).toHaveBeenCalledWith('sv03.5-199_holo', { quantity: 2 });

    await recevoir([carte({ quantity: 2 })]);
    bouton('En retirer un en Holo')?.click();
    expect(repository.modifier).toHaveBeenLastCalledWith('sv03.5-199_holo', { quantity: 1 });
  });

  it('choisit l’état, et le retire en touchant de nouveau le même', async () => {
    await recevoir([carte()]);
    bouton('Bon état')?.click();
    expect(repository.modifier).toHaveBeenCalledWith('sv03.5-199_holo', { condition: 'good' });

    await recevoir([carte({ condition: 'good' })]);
    expect(bouton('Bon état')?.getAttribute('aria-pressed')).toBe('true');
    bouton('Bon état')?.click();
    expect(repository.modifier).toHaveBeenLastCalledWith('sv03.5-199_holo', { condition: null });
  });

  it('montre les états rares sur demande', async () => {
    await recevoir([carte()]);
    expect(bouton('Excellente')).toBeUndefined();
    bouton('Plus de choix')?.click();
    fixture.detectChanges();
    expect(bouton('Excellente')).toBeDefined();
  });

  it('montre chaque version possédée avec son prix et sa quantité', async () => {
    const reverse = carte({
      id: 'sv03.5-199_reverse',
      variant: 'reverse',
      quantity: 2,
      estimatedPrice: { eur: 20, source: 'cardmarket', fetchedAt: ajout },
    });
    await recevoir([reverse, carte()]);
    const versions = [...el().querySelectorAll('.l-fiche__version')];
    expect(versions.map((v) => v.getAttribute('aria-label'))).toEqual([
      'Version Reverse',
      'Version Holo',
    ]);
    expect(versions[0].querySelector('output')?.textContent?.trim()).toBe('2');
    expect(versions[0].textContent?.replace(/\s/g, ' ')).toContain('20,00 € l’une');
    expect(texte().replace(/\s/g, ' ')).toContain('352,43 €');
    expect(texte()).toContain('Pour tes 3 exemplaires');

    bouton('En ajouter un en Reverse')?.click();
    expect(repository.modifier).toHaveBeenCalledWith('sv03.5-199_reverse', { quantity: 3 });
  });

  it('ouvre la fiche depuis le tcgdexId de la carte', async () => {
    fixture.componentRef.setInput('id', 'sv03.5-199');
    await recevoir([carte()]);
    expect(TestBed.inject(TitreEnteteService).titre()).toBe('Dracaufeu-ex');
  });

  it('ajoute une version connue de TCGdex pas encore possédée, avec son prix', async () => {
    lire.mockResolvedValueOnce({
      estimation: { eur: 40, source: 'cardmarket', fetchedAt: ajout },
      details: { category: 'Pokémon', rarity: 'Illustration spéciale rare', types: ['Feu'] },
    });
    await recevoir([carte()]);
    const ajouts = [...el().querySelectorAll('[aria-labelledby="titre-ajout"] .puce')];
    expect(ajouts.map((b) => b.textContent?.trim())).toEqual(['+ Reverse']);

    bouton('+ Reverse')?.click();
    await fixture.whenStable();
    expect(lire).toHaveBeenCalledWith('sv03.5-199', 'reverse');
    expect(repository.ajouter).toHaveBeenCalledWith({
      tcgdexId: 'sv03.5-199',
      setId: 'sv03.5',
      localId: '199',
      name: 'Dracaufeu-ex',
      imageUrl: 'https://assets.tcgdex.net/fr/sv/sv03.5/199',
      variant: 'reverse',
      estimatedPrice: { eur: 40, source: 'cardmarket', fetchedAt: ajout },
      details: { category: 'Pokémon', rarity: 'Illustration spéciale rare', types: ['Feu'] },
    });
  });

  it('reprend les détails d’une version déjà là si TCGdex ne répond pas (ADR 0034)', async () => {
    lire.mockRejectedValueOnce(new Error('hors ligne'));
    const details = { category: 'Pokémon', rarity: 'Double rare', types: ['Feu'] };
    await recevoir([carte({ details })]);
    bouton('+ Reverse')?.click();
    await fixture.whenStable();
    expect(repository.ajouter).toHaveBeenCalledWith(
      expect.objectContaining({ variant: 'reverse', estimatedPrice: null, details }),
    );
  });

  it('ne propose plus d’ajout quand toutes les versions sont là', async () => {
    await recevoir([carte(), carte({ id: 'sv03.5-199_reverse', variant: 'reverse' })]);
    expect(el().querySelector('[aria-labelledby="titre-ajout"]')).toBeNull();
  });

  it('retire une version parmi d’autres sans quitter la fiche', async () => {
    await recevoir([carte(), carte({ id: 'sv03.5-199_reverse', variant: 'reverse' })]);
    bouton('Retirer la version Reverse')?.click();
    fixture.detectChanges();
    const dialogue = el().querySelector<HTMLDialogElement>(
      'dialog[aria-labelledby="titre-suppression"]',
    )!;
    expect(dialogue.textContent).toContain('Retirer Dracaufeu-ex en Reverse ?');
    bouton('Oui, la retirer')?.click();
    await fixture.whenStable();
    expect(repository.supprimer).toHaveBeenCalledWith('sv03.5-199_reverse');
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('retire la carte après confirmation et revient à la collection', async () => {
    await recevoir([carte({ quantity: 3 })]);
    bouton('Retirer de ma collection')?.click();
    fixture.detectChanges();
    const dialogue = el().querySelector<HTMLDialogElement>(
      'dialog[aria-labelledby="titre-suppression"]',
    )!;
    expect(dialogue.open).toBe(true);
    expect(dialogue.textContent).toContain('Tes 3 exemplaires disparaîtront');

    bouton('Non, la garder')?.click();
    expect(dialogue.open).toBe(false);
    expect(repository.supprimer).not.toHaveBeenCalled();

    bouton('Retirer de ma collection')?.click();
    fixture.detectChanges();
    bouton('Oui, la retirer')?.click();
    await fixture.whenStable();
    expect(repository.supprimer).toHaveBeenCalledWith('sv03.5-199_holo');
    expect(navigateByUrl).toHaveBeenCalledWith('/collection');
  });

  it('affiche l’erreur d’une écriture refusée', async () => {
    repository.modifier.mockRejectedValueOnce(new EcritureRefusee('Aucune collection ouverte.'));
    await recevoir([carte()]);
    bouton('En ajouter un en Holo')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el().querySelector('[role="alert"]')?.textContent).toContain('Aucune collection ouverte.');
  });

  it('dit quand la carte n’est plus dans la collection', async () => {
    await recevoir([pikachu]);
    expect(texte()).toContain('Cette carte n\'est plus dans ta collection');
  });
});
