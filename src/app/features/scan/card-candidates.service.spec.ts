import { TestBed } from '@angular/core/testing';

import { TcgdexService } from '../../data/tcgdex/tcgdex.service';
import { CardCandidatesService } from './card-candidates.service';
import { FIXTURE_CARDS, FIXTURE_SETS } from './matching/card-index.fixture';
import { parseCardNumber } from './parsing/card-text-parser';

describe('CardCandidatesService', () => {
  let tcgdex: {
    getCardIndex: ReturnType<typeof vi.fn>;
    getSets: ReturnType<typeof vi.fn>;
    getSerieSets: ReturnType<typeof vi.fn>;
    findSetsByCode: ReturnType<typeof vi.fn>;
  };
  let service: CardCandidatesService;

  beforeEach(() => {
    tcgdex = {
      getCardIndex: vi.fn().mockResolvedValue(FIXTURE_CARDS),
      getSets: vi.fn().mockResolvedValue(FIXTURE_SETS),
      getSerieSets: vi
        .fn()
        .mockImplementation(async (serie: string) =>
          FIXTURE_SETS.filter((s) => (serie === 'tcgp' ? s.id === 'A1' : s.id.startsWith(serie))),
        ),
      findSetsByCode: vi.fn().mockResolvedValue([FIXTURE_SETS.find((s) => s.id === 'sv01')]),
    };
    TestBed.configureTestingModule({ providers: [{ provide: TcgdexService, useValue: tcgdex }] });
    service = TestBed.inject(CardCandidatesService);
  });

  it('résout le code lu et classe les candidats', async () => {
    const result = await service.find({
      number: parseCardNumber('025/198'),
      setCode: 'SVI',
      name: 'Terracool',
    });
    expect(tcgdex.findSetsByCode).toHaveBeenCalledWith('SVI');
    expect(result[0].card.id).toBe('sv01-025');
    expect(result[0].evidence.code).toBe(true);
  });

  it('exclut TCG Pocket', async () => {
    const result = await service.find({ number: null, setCode: null, name: 'Salamèche' });
    expect(result.map((c) => c.card.id)).toEqual(['sv03.5-004', 'base1-46']);
    expect(tcgdex.getSerieSets).toHaveBeenCalledWith('tcgp');
  });

  it('préfère l’époque Wizards quand le copyright date d’avant 2004', async () => {
    const result = await service.find({
      number: null,
      setCode: null,
      name: 'Salamèche',
      copyrightYear: 1999,
    });
    expect(result.map((c) => c.card.id)).toEqual(['base1-46', 'sv03.5-004']);
  });

  it('construit l’index une seule fois', async () => {
    await service.find({ number: null, setCode: null, name: 'Pikachu' });
    await service.find({ number: null, setCode: null, name: 'Absol' });
    expect(tcgdex.getCardIndex).toHaveBeenCalledTimes(1);
    expect(tcgdex.findSetsByCode).not.toHaveBeenCalled();
  });

  it('cherche sans le code si sa résolution échoue', async () => {
    tcgdex.findSetsByCode.mockRejectedValue(new Error('hors ligne'));
    const result = await service.find({
      number: parseCardNumber('025/198'),
      setCode: 'SVI',
      name: 'Terracool',
    });
    expect(result[0].card.id).toBe('sv01-025');
    expect(result[0].evidence.code).toBe(false);
  });

  it('réessaie de charger l’index après un échec', async () => {
    tcgdex.getCardIndex.mockRejectedValueOnce(new Error('hors ligne'));
    await expect(service.loadIndex()).rejects.toThrow('hors ligne');
    await expect(service.loadIndex()).resolves.toBeDefined();
  });
});
