import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { CameraService, CameraState } from '../camera.service';
import { CardCandidatesService } from '../card-candidates.service';
import { CardDetectorService } from '../card-detector.service';
import { CardReaderService, ParsedCard } from '../card-reader.service';
import { OcrService } from '../ocr.service';
import { ScanPage } from './scan.page';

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
    read = vi.fn(async () => ({ parsed: lu }));
    loadIndex = vi.fn(async () => undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CameraService, useValue: camera },
        { provide: CardReaderService, useValue: { read } },
        { provide: CardDetectorService, useValue: { warmUp: vi.fn(async () => undefined) } },
        { provide: OcrService, useValue: { warmUp: vi.fn(async () => undefined) } },
        { provide: CardCandidatesService, useValue: { loadIndex } },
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

  it('lit la carte au déclenchement et montre ce qui a été lu', async () => {
    const el = await ouvrir();
    el.querySelector<HTMLButtonElement>('.declencheur')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(read).toHaveBeenCalled();
    expect(texte(el)).toContain('Pikachu');
    expect(texte(el)).toContain('N° 58/102');
    expect(el.querySelector('.declencheur')).toBeNull();
  });

  it('revient à la visée avec « Recommencer »', async () => {
    const el = await ouvrir();
    el.querySelector<HTMLButtonElement>('.declencheur')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Recommencer'))!.click();
    fixture.detectChanges();

    expect(el.querySelector('.declencheur')).not.toBeNull();
    expect(texte(el)).toContain('Place ta carte dans le cadre');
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
