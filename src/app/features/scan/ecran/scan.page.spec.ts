import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { CollectionActiveService } from '../../../core/collection-active.service';
import { CollectionRepository } from '../../../data/cartes/collection-repository';
import { TcgdexService } from '../../../data/tcgdex/tcgdex.service';
import { DUREE_CONFIRMATION_MS, EtatAjout } from '../ajout/ajout-scan';
import { AjoutScanService } from '../ajout/ajout-scan.service';
import { CameraService, CameraState } from '../camera.service';
import { CardCandidatesService } from '../card-candidates.service';
import { CardDetectorService } from '../card-detector.service';
import { CardReaderService, ParsedCard } from '../card-reader.service';
import { OcrService } from '../ocr.service';
import { CardCandidate, rankCandidates } from '../matching/candidate-ranking';
import { buildCardIndex } from '../matching/card-index';
import { FIXTURE_CARDS, FIXTURE_POCKET_SETS, FIXTURE_SETS } from '../matching/card-index.fixture';
import { ScanPage } from './scan.page';

const index = buildCardIndex(FIXTURE_CARDS, FIXTURE_SETS, { excluded: FIXTURE_POCKET_SETS });

describe('ScanPage', () => {
  let fixture: ComponentFixture<ScanPage>;
  let camera: {
    state: ReturnType<typeof signal<CameraState>>;
    error: ReturnType<typeof signal<string | null>>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    takePhoto: ReturnType<typeof vi.fn>;
    grabFrame: ReturnType<typeof vi.fn>;
  };
  let read: ReturnType<typeof vi.fn>;
  let loadIndex: ReturnType<typeof vi.fn>;
  let find: ReturnType<typeof vi.fn<() => Promise<CardCandidate[]>>>;
  let getCard: ReturnType<typeof vi.fn>;
  let ajouter: ReturnType<typeof vi.fn<() => Promise<EtatAjout>>>;

  const proposes = rankCandidates(index, { name: 'Dracaufeu', number: null, setCode: null });

  const lu: ParsedCard = {
    name: 'Pikachu',
    number: { localId: '58', total: '102', number: 58, totalNumber: 102 },
    setCode: null,
  };

  async function ouvrir(etatCamera: CameraState = 'on'): Promise<HTMLElement> {
    camera = {
      state: signal<CameraState>('off'),
      error: signal<string | null>(null),
      start: vi.fn(async () => {
        camera.state.set(etatCamera);
        if (etatCamera === 'error') camera.error.set('Aucune caméra trouvée.');
      }),
      stop: vi.fn(),
      takePhoto: vi.fn(async () => null),
      grabFrame: vi.fn(() => document.createElement('canvas')),
    };
    read = vi.fn(async () => lecture(lu));
    loadIndex = vi.fn(async () => index);
    find = vi.fn(async () => proposes);
    // Fiche TCGdex sans versions connues : toutes sont proposées.
    getCard = vi.fn(async () => undefined);
    ajouter = vi.fn(async (): Promise<EtatAjout> => ({ statut: 'fait' }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CameraService, useValue: camera },
        { provide: CardReaderService, useValue: { read } },
        { provide: CardDetectorService, useValue: { warmUp: vi.fn(async () => undefined) } },
        { provide: OcrService, useValue: { warmUp: vi.fn(async () => undefined) } },
        { provide: CardCandidatesService, useValue: { loadIndex, find } },
        { provide: TcgdexService, useValue: { getCard } },
        { provide: CollectionActiveService, useValue: { active: () => ({ id: 'm' }) } },
        { provide: AjoutScanService, useValue: { ajouter } },
        { provide: CollectionRepository, useValue: { lignesDeCarte: async () => [] } },
      ],
    });
    fixture = TestBed.createComponent(ScanPage);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function texte(el: HTMLElement): string {
    return el.textContent?.replace(/\s+/g, ' ') ?? '';
  }

  /** Résultat de lecture réduit à ce que l'écran utilise. */
  function lecture(parsed: ParsedCard) {
    return {
      parsed,
      card: { toDataURL: () => 'data:image/jpeg;base64,AAAA' },
      name: { ocr: { text: parsed.name ?? '' } },
      bottom: { ocr: { text: '58/102 ©1999 Wizards' } },
    };
  }

  async function declencher(el: HTMLElement): Promise<void> {
    el.querySelector<HTMLButtonElement>('.declencheur')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const bouton = (el: HTMLElement, libelle: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes(libelle),
    )!;

  beforeEach(() => TestBed.resetTestingModule());

  it('allume la caméra et précharge la lecture à l’ouverture', async () => {
    const el = await ouvrir();
    expect(camera.start).toHaveBeenCalled();
    expect(loadIndex).toHaveBeenCalled();
    expect(texte(el)).toContain('Place ta carte dans le cadre');
  });

  it('a toujours un grand bouton « Fermer » qui ramène à la collection', async () => {
    const el = await ouvrir('error');
    const fermer = [...el.querySelectorAll('a')].find((a) => a.textContent?.includes('Fermer'));
    expect(fermer?.getAttribute('href')).toBe('/collection');
  });

  it('lit la carte au déclenchement et propose les cartes trouvées', async () => {
    const el = await ouvrir();
    await declencher(el);

    expect(read).toHaveBeenCalled();
    expect(find).toHaveBeenCalledWith({
      ...lu,
      nameText: 'Pikachu',
      copyrightYear: 1999,
    });
    expect(texte(el)).toContain('Quelle carte ?');
    expect(texte(el)).toContain('Pikachu');
    expect(texte(el)).toContain('N° 58/102');
    expect(el.querySelectorAll('.candidat').length).toBe(proposes.length);
  });

  /** Touche la première carte proposée et attend la saisie des exemplaires. */
  async function choisirLaPremiere(el: HTMLElement): Promise<void> {
    await declencher(el);
    el.querySelector<HTMLButtonElement>('.candidat')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  /** Un exemplaire de plus ou de moins dans une version. */
  function toucher(el: HTMLElement, libelle: string): void {
    el.querySelector<HTMLButtonElement>(`button[aria-label="${libelle}"]`)!.click();
    fixture.detectChanges();
  }
  const plus = (el: HTMLElement, version: string) => toucher(el, `En ajouter une en ${version}`);

  /** Un seul exemplaire, en Holo. */
  function saisirHolo(el: HTMLElement): void {
    toucher(el, 'En retirer une en Normale');
    plus(el, 'Holo');
  }

  /** Saisit un exemplaire en Holo et valide. */
  async function validerHolo(el: HTMLElement): Promise<void> {
    saisirHolo(el);
    bouton(el, 'Ajouter la carte').click();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('fait indiquer les exemplaires, ajoute la carte, puis revient tout seul au viseur', async () => {
    const el = await ouvrir();
    await choisirLaPremiere(el);

    expect(el.querySelector('app-choix-candidats')).toBeNull();
    expect(el.querySelector('app-choix-variante')).not.toBeNull();
    expect(getCard).toHaveBeenCalledWith(proposes[0].card.id);
    expect(texte(el)).toContain('Combien en ajouter ?');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      // Sans `whenStable`, qui attend avec les minuteries simulées.
      saisirHolo(el);
      bouton(el, 'Ajouter la carte').click();
      await ajouter.mock.results[0].value;
      await Promise.resolve();
      fixture.detectChanges();

      expect(ajouter).toHaveBeenCalledWith(
        expect.objectContaining({ carte: proposes[0].card, exemplaires: [{ variant: 'holo', quantite: 1 }] }),
      );
      expect(el.querySelector('app-choix-variante')).toBeNull();
      expect(texte(el)).toContain('Ajoutée !');
      expect(texte(el)).toContain(`${proposes[0].card.name} — Holo`);
      expect(texte(el)).toContain('C’est noté !');

      vi.advanceTimersByTime(DUREE_CONFIRMATION_MS);
      fixture.detectChanges();
      expect(el.querySelector('.declencheur')).not.toBeNull();
      expect(texte(el)).toContain('Place ta carte dans le cadre');
    } finally {
      vi.useRealTimers();
    }
  });

  it('repart scanner tout de suite avec « Scanner la suivante »', async () => {
    const el = await ouvrir();
    await choisirLaPremiere(el);
    await validerHolo(el);
    bouton(el, 'Scanner la suivante').click();
    fixture.detectChanges();
    expect(el.querySelector('.declencheur')).not.toBeNull();
  });

  it('ajoute plusieurs exemplaires en une fois', async () => {
    const el = await ouvrir();
    await choisirLaPremiere(el);
    plus(el, 'Normale');
    plus(el, 'Normale');
    bouton(el, 'Ajouter 3 cartes').click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(ajouter).toHaveBeenCalledOnce();
    expect(ajouter).toHaveBeenCalledWith(
      expect.objectContaining({ exemplaires: [{ variant: 'normal', quantite: 3 }] }),
    );
    expect(texte(el)).toContain('3 cartes ajoutées !');
  });

  it('dit pourquoi l’ajout a échoué et propose de réessayer', async () => {
    const el = await ouvrir();
    ajouter.mockResolvedValueOnce({ statut: 'erreur', message: 'Pas d’Internet.' });
    await choisirLaPremiere(el);
    await validerHolo(el);

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Pas d’Internet.');
    bouton(el, 'Réessayer').click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(ajouter).toHaveBeenCalledTimes(2);
    expect(texte(el)).toContain('Ajoutée !');
  });

  it('ajoute aussi une carte trouvée par la recherche manuelle', async () => {
    const el = await ouvrir();
    bouton(el, 'Chercher à la main').click();
    await fixture.whenStable();
    fixture.detectChanges();
    const champ = el.querySelector<HTMLInputElement>('input[type="search"]')!;
    champ.value = 'Salameche';
    champ.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('.recherche-manuelle__carte')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    await validerHolo(el);

    expect(ajouter).toHaveBeenCalledWith(
      expect.objectContaining({ carte: expect.objectContaining({ name: 'Salamèche' }) }),
    );
    expect(texte(el)).toContain('Ajoutée !');

    // La suivante se cherche aussi à la main, avec la recherche précédente.
    bouton(el, 'Chercher la suivante').click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector<HTMLInputElement>('input[type="search"]')!.value).toBe('Salameche');
    bouton(el, 'Scanner une carte').click();
    fixture.detectChanges();
    expect(el.querySelector('app-recherche-manuelle')).toBeNull();
    expect(el.querySelector('.declencheur')).not.toBeNull();
  });

  it('reste en recherche manuelle après « Aucune de celles-ci »', async () => {
    const el = await ouvrir();
    await declencher(el);
    bouton(el, 'Aucune de celles-ci').click();
    await fixture.whenStable();
    fixture.detectChanges();
    const champ = el.querySelector<HTMLInputElement>('input[type="search"]')!;
    champ.value = 'Salameche';
    champ.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('.recherche-manuelle__carte')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    await validerHolo(el);
    bouton(el, 'Chercher la suivante').click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('app-recherche-manuelle')).not.toBeNull();
    expect(texte(el)).not.toContain('J’ai lu sur ta photo');
  });

  it('revient aux cartes proposées avec « Changer de carte »', async () => {
    const el = await ouvrir();
    await choisirLaPremiere(el);
    bouton(el, 'Changer de carte').click();
    fixture.detectChanges();

    expect(el.querySelector('app-choix-variante')).toBeNull();
    expect(el.querySelectorAll('.candidat').length).toBe(proposes.length);
  });

  it('revient à la visée avec « Reprendre une photo »', async () => {
    const el = await ouvrir();
    await declencher(el);
    bouton(el, 'Reprendre une photo').click();
    fixture.detectChanges();

    expect(el.querySelector('app-choix-candidats')).toBeNull();
    expect(el.querySelector('.declencheur')).not.toBeNull();
  });

  it('passe à la recherche manuelle si la recherche de candidats échoue', async () => {
    const el = await ouvrir();
    find.mockRejectedValueOnce(new Error('TCGdex'));
    await declencher(el);
    expect(texte(el)).toContain('Je ne trouve pas cette carte');
    expect(el.querySelector('app-recherche-manuelle')).not.toBeNull();
  });

  it('dit quand rien n’est lu et propose de recommencer ou de chercher à la main', async () => {
    const el = await ouvrir();
    read.mockResolvedValueOnce(lecture({ name: null, number: null, setCode: null }));
    await declencher(el);

    expect(find).not.toHaveBeenCalled();
    expect(texte(el)).toContain('Je n’ai rien pu lire.');
    bouton(el, 'Recommencer').click();
    fixture.detectChanges();
    expect(el.querySelector('.declencheur')).not.toBeNull();
  });

  it('ouvre la recherche manuelle sans quitter le scan', async () => {
    const el = await ouvrir();
    bouton(el, 'Chercher à la main').click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('app-recherche-manuelle')).not.toBeNull();
    expect(texte(el)).not.toContain('J’ai lu sur ta photo');
  });

  it('dit quand la lecture échoue', async () => {
    const el = await ouvrir();
    read.mockRejectedValueOnce(new Error('OpenCV'));
    el.querySelector<HTMLButtonElement>('.declencheur')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(texte(el)).toContain('Je n’ai pas réussi à lire la carte.');
  });

  it('explique un refus de caméra et propose de réessayer ou de chercher à la main', async () => {
    const el = await ouvrir('error');
    expect(texte(el)).toContain('Aucune caméra trouvée.');
    expect(texte(el)).toContain('Réessayer');
    expect(texte(el)).toContain('Chercher à la main');
    expect(el.querySelector('.declencheur')).toBeNull();
  });

  it('éteint la caméra en quittant l’écran', async () => {
    await ouvrir();
    fixture.destroy();
    expect(camera.stop).toHaveBeenCalled();
  });
});
