import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CardCandidatesService } from '../scan/card-candidates.service';
import { CardIndex, IndexedCard, buildCardIndex } from '../scan/matching/card-index';
import {
  FIXTURE_CARDS,
  FIXTURE_POCKET_SETS,
  FIXTURE_SETS,
} from '../scan/matching/card-index.fixture';
import { RechercheManuelle } from './recherche-manuelle';

const index = buildCardIndex(FIXTURE_CARDS, FIXTURE_SETS, { excluded: FIXTURE_POCKET_SETS });

describe('RechercheManuelle', () => {
  let fixture: ComponentFixture<RechercheManuelle>;
  let el: HTMLElement;
  let loadIndex: ReturnType<typeof vi.fn<() => Promise<CardIndex>>>;

  async function creer(): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        { provide: CardCandidatesService, useValue: { loadIndex } },
        { provide: CollectionActiveService, useValue: { active: () => ({ id: 'm' }) } },
      ],
    });
    await afficher();
  }

  /** Rappelée, simule un retour sur la recherche dans la même session. */
  async function afficher(): Promise<void> {
    fixture = TestBed.createComponent(RechercheManuelle);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function taper(selecteur: string, valeur: string): void {
    const champ = el.querySelector<HTMLInputElement | HTMLSelectElement>(selecteur)!;
    champ.value = valeur;
    champ.dispatchEvent(new Event(champ instanceof HTMLSelectElement ? 'change' : 'input'));
    fixture.detectChanges();
  }

  const noms = () => [...el.querySelectorAll('.carte__nom')].map((n) => n.textContent?.trim());
  const suggestions = () =>
    [...el.querySelectorAll<HTMLButtonElement>('.recherche-manuelle__suggestion')];
  const compte = () => el.querySelector('.recherche-manuelle__compte')?.textContent?.trim();

  beforeEach(() => {
    TestBed.resetTestingModule();
    loadIndex = vi.fn(async () => index);
  });

  it('invite à chercher tant que rien n’est saisi', async () => {
    await creer();
    expect(compte()).toContain('Tape le nom de la carte');
    expect(noms()).toEqual([]);
  });

  it('trouve « Salameche » sans accent, et propose le nom', async () => {
    await creer();
    taper('input[type="search"]', 'salame');
    expect(suggestions().map((b) => b.textContent?.trim())).toEqual(['Salamèche 2']);
    expect(noms()).toEqual(['Salamèche', 'Salamèche']);

    suggestions()[0].click();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('input[type="search"]')!.value).toBe('Salamèche');
    expect(suggestions()).toEqual([]);
    expect(compte()).toBe('2 cartes trouvées.');
  });

  it('trouve par extension et numéro', async () => {
    await creer();
    taper('select', 'sv03.5');
    taper('input[type="text"]', '25');
    expect(noms()).toEqual(['Pikachu']);
    expect(el.querySelector('.carte__pied')?.textContent).toContain('025/165');
  });

  it('garde les champs au retour, et chaque croix ne vide que le sien', async () => {
    await creer();
    const valeur = (s: string) => el.querySelector<HTMLInputElement | HTMLSelectElement>(s)!.value;
    const croix = (nom: string) => el.querySelector<HTMLButtonElement>(`[aria-label="${nom}"]`);
    expect(croix('Vider le nom')).toBeNull();
    taper('input[type="search"]', 'pika');
    taper('input[type="text"]', '25');
    taper('select', 'sv03.5');
    fixture.destroy();

    await afficher();
    expect(valeur('input[type="search"]')).toBe('pika');
    expect(valeur('input[type="text"]')).toBe('25');
    expect(valeur('select')).toBe('sv03.5');
    expect(suggestions()).toEqual([]);
    expect(noms()).toEqual(['Pikachu']);

    croix('Vider le nom')!.click();
    fixture.detectChanges();
    expect(valeur('input[type="search"]')).toBe('');
    expect(valeur('input[type="text"]')).toBe('25');
    croix('Vider le numéro')!.click();
    croix("Vider l'extension")!.click();
    fixture.detectChanges();
    expect(valeur('input[type="text"]')).toBe('');
    expect(valeur('select')).toBe('');
    expect(croix('Vider le numéro')).toBeNull();
  });

  it('émet la carte touchée', async () => {
    await creer();
    const choisies: IndexedCard[] = [];
    fixture.componentInstance.carteChoisie.subscribe((c) => choisies.push(c));
    taper('input[type="search"]', 'dracofeu');
    el.querySelector<HTMLButtonElement>('.recherche-manuelle__carte')!.click();
    expect(choisies.map((c) => c.id)).toEqual(['base1-4']);
  });

  it('propose de réessayer si la liste des cartes ne se charge pas', async () => {
    loadIndex.mockRejectedValueOnce(new Error('hors ligne'));
    await creer();
    const alerte = el.querySelector('[role="alert"]');
    expect(alerte?.textContent).toContain('Impossible de charger');

    alerte!.querySelector('button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(loadIndex).toHaveBeenCalledTimes(2);
  });
});
