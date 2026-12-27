import { TestBed } from '@angular/core/testing';

import { TcgdexCard } from '../tcgdex/tcgdex.models';
import { TcgdexService } from '../tcgdex/tcgdex.service';
import { PrixEstimeService } from './prix-estime.service';

const MAINTENANT = new Date(Date.UTC(2026, 11, 23, 12));

const STATS_VIDES = { avg: null, low: null, trend: null, avg1: null, avg7: null, avg30: null };

const POMDEPIK: TcgdexCard = {
  id: 'sv01-001',
  localId: '001',
  name: 'Pomdepik',
  types: [],
  dexIds: [],
  set: { id: 'sv01', name: 'Écarlate et Violet', cardCount: { total: 258, official: 198 } },
  cardmarket: {
    updated: '2026-12-23T10:32:27.633Z',
    normal: { ...STATS_VIDES, trend: 0.04 },
    holo: { ...STATS_VIDES, trend: 0.13 },
  },
};

describe('PrixEstimeService', () => {
  let getCard: ReturnType<typeof vi.fn>;
  let imageAnglaise: ReturnType<typeof vi.fn>;
  let service: PrixEstimeService;

  beforeEach(() => {
    getCard = vi.fn();
    imageAnglaise = vi.fn(async () => undefined);
    TestBed.configureTestingModule({
      providers: [{ provide: TcgdexService, useValue: { getCard, imageAnglaise } }],
    });
    service = TestBed.inject(PrixEstimeService);
  });

  it('estime le prix de la variante demandée', async () => {
    getCard.mockResolvedValue(POMDEPIK);

    await expect(service.estimer('sv01-001', 'reverse', MAINTENANT)).resolves.toEqual({
      eur: 0.13,
      source: 'cardmarket',
      fetchedAt: MAINTENANT,
    });
    expect(getCard).toHaveBeenCalledWith('sv01-001');
  });

  it('donne l’image française, sinon l’anglaise, sans perdre le prix si elle échoue', async () => {
    getCard.mockResolvedValue({ ...POMDEPIK, image: 'fr' });
    expect((await service.lire('sv01-001', 'normal', MAINTENANT)).image).toBe('fr');
    expect(imageAnglaise).not.toHaveBeenCalled();

    getCard.mockResolvedValue(POMDEPIK);
    imageAnglaise.mockResolvedValueOnce('en');
    expect((await service.lire('sv01-001', 'normal', MAINTENANT)).image).toBe('en');

    imageAnglaise.mockRejectedValueOnce(new Error('hors ligne'));
    const lecture = await service.lire('sv01-001', 'normal', MAINTENANT);
    expect(lecture.image).toBeUndefined();
    expect(lecture.estimation?.eur).toBe(0.04);
  });

  it('renvoie null pour une carte inconnue de TCGdex', async () => {
    getCard.mockResolvedValue(undefined);

    await expect(service.estimer('xx-999', 'normal', MAINTENANT)).resolves.toBeNull();
  });

  it('renvoie null pour une carte sans prix Cardmarket', async () => {
    getCard.mockResolvedValue({ ...POMDEPIK, cardmarket: undefined });

    await expect(service.estimer('sv01-001', 'normal', MAINTENANT)).resolves.toBeNull();
  });

  it('propage une erreur réseau', async () => {
    getCard.mockRejectedValue(new Error('hors ligne'));

    await expect(service.estimer('sv01-001', 'normal', MAINTENANT)).rejects.toThrow('hors ligne');
  });
});
