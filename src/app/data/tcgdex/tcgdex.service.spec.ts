import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { IDBFactory } from 'fake-indexeddb';

import { APP_CACHE } from '../cache/app-cache';
import { IdbCache } from '../cache/idb-cache';
import { TcgdexApiCard, TcgdexApiSet, TcgdexApiSetBrief } from './tcgdex-api.types';
import {
  TCGDEX_API_URL,
  TCGDEX_CARTES_ANGLAISES_URL,
  TCGDEX_TTL,
  TcgdexService,
} from './tcgdex.service';

const SETS_URL = `${TCGDEX_API_URL}/sets`;
const SET_URL = `${TCGDEX_API_URL}/sets/sv01`;
const CARD_URL = `${TCGDEX_API_URL}/cards/sv01-001`;
const START = Date.UTC(2026, 11, 20, 12);

const SETS: TcgdexApiSetBrief[] = [
  { id: 'base1', name: 'Set de Base', cardCount: { total: 102, official: 102 } },
  {
    id: 'sv01',
    name: 'Écarlate et Violet',
    logo: 'https://assets.tcgdex.net/fr/sv/sv01/logo',
    cardCount: { total: 258, official: 198 },
  },
];

const SET: TcgdexApiSet = {
  id: 'sv01',
  name: 'Écarlate et Violet',
  cardCount: { total: 258, official: 198 },
  releaseDate: '2023-03-31',
  cards: [{ id: 'sv01-001', localId: '001', name: 'Pomdepik' }],
};

function card(trend: number): TcgdexApiCard {
  return {
    id: 'sv01-001',
    localId: '001',
    name: 'Pomdepik',
    set: { id: 'sv01', name: 'Écarlate et Violet', cardCount: { total: 258, official: 198 } },
    pricing: { cardmarket: { updated: '2026-12-20T12:30:01Z', unit: 'EUR', trend } },
  };
}

describe('TcgdexService', () => {
  let now: number;
  let cache: IdbCache;
  let service: TcgdexService;
  let http: HttpTestingController;

  beforeEach(() => {
    now = START;
    cache = new IdbCache({ factory: new IDBFactory(), now: () => now });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CACHE, useValue: cache },
      ],
    });
    service = TestBed.inject(TcgdexService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** La requête part après la lecture (asynchrone) du cache : on l'attend. */
  function expectRequest(url: string) {
    return vi.waitFor(() => http.expectOne({ method: 'GET', url }));
  }

  /** Laisse le service lire le cache, puis vérifie qu'il n'a rien demandé au réseau. */
  async function settle<T>(promise: Promise<T>): Promise<T> {
    const value = await promise;
    http.expectNone(() => true);
    return value;
  }

  describe('getSets', () => {
    it('appelle /v2/fr/sets et convertit la réponse', async () => {
      const result = service.getSets();
      (await expectRequest(SETS_URL)).flush(SETS);

      const sets = await result;
      expect(sets.map((s) => s.id)).toEqual(['base1', 'sv01']);
      expect(sets[1]).toEqual({
        id: 'sv01',
        name: 'Écarlate et Violet',
        logo: 'https://assets.tcgdex.net/fr/sv/sv01/logo',
        cardCount: { total: 258, official: 198 },
      });
    });

    it('met la réponse brute en cache sous son URL', async () => {
      const result = service.getSets();
      (await expectRequest(SETS_URL)).flush(SETS);
      await result;

      expect(await cache.get(SETS_URL)).toEqual(SETS);
    });

    it('sert le cache pendant 7 jours, puis rappelle TCGdex', async () => {
      const first = service.getSets();
      (await expectRequest(SETS_URL)).flush(SETS);
      await first;

      now += TCGDEX_TTL.sets - 1;
      expect(await settle(service.getSets())).toHaveLength(2);

      now += 1;
      const refreshed = service.getSets();
      (await expectRequest(SETS_URL)).flush(SETS.slice(0, 1));
      expect(await refreshed).toHaveLength(1);
    });
  });

  describe('getSet', () => {
    it('appelle /v2/fr/sets/{id} et renvoie les cartes', async () => {
      const result = service.getSet('sv01');
      (await expectRequest(SET_URL)).flush(SET);

      const set = await result;
      expect(set?.releaseDate).toBe('2023-03-31');
      expect(set?.cards).toEqual([{ id: 'sv01-001', localId: '001', name: 'Pomdepik' }]);
    });

    it('encode l’id dans l’URL', async () => {
      const result = service.getSet('a/b c');
      (await expectRequest(`${TCGDEX_API_URL}/sets/a%2Fb%20c`)).flush(SET);
      await result;
    });

    it('renvoie undefined sur un 404', async () => {
      const result = service.getSet('sv01');
      (await expectRequest(SET_URL)).flush(
        { status: 404 },
        { status: 404, statusText: 'Not Found' },
      );
      expect(await result).toBeUndefined();
    });
  });

  describe('getSeries et getSerie', () => {
    it('appelle /v2/fr/series et garde l’id et le nom', async () => {
      const result = service.getSeries();
      (await expectRequest(`${TCGDEX_API_URL}/series`)).flush([
        { id: 'sv', name: 'Écarlate et Violet', logo: 'https://assets.tcgdex.net/fr/sv/sv01/logo' },
      ]);
      expect(await result).toEqual([{ id: 'sv', name: 'Écarlate et Violet' }]);
    });

    it('appelle /v2/fr/series/{id} et convertit ses extensions', async () => {
      const result = service.getSerie('sv');
      (await expectRequest(`${TCGDEX_API_URL}/series/sv`)).flush({
        id: 'sv',
        name: 'Écarlate et Violet',
        sets: [SETS[1]],
      });
      const serie = await result;
      expect(serie?.sets.map((s) => s.id)).toEqual(['sv01']);
      expect(serie?.sets[0]?.cardCount).toEqual({ total: 258, official: 198 });
    });

    it('sert une série depuis le cache pendant 7 jours', async () => {
      const first = service.getSerie('sv');
      (await expectRequest(`${TCGDEX_API_URL}/series/sv`)).flush({
        id: 'sv',
        name: 'EV',
        sets: [],
      });
      await first;

      now += TCGDEX_TTL.series - 1;
      expect((await settle(service.getSerie('sv')))?.name).toBe('EV');
    });

    it('renvoie undefined sur un 404', async () => {
      const result = service.getSerie('inconnue');
      (await expectRequest(`${TCGDEX_API_URL}/series/inconnue`)).flush(
        { status: 404 },
        { status: 404, statusText: 'Not Found' },
      );
      expect(await result).toBeUndefined();
    });
  });

  describe('getCard', () => {
    it('appelle /v2/fr/cards/{id} et lit les prix Cardmarket', async () => {
      const result = service.getCard('sv01-001');
      (await expectRequest(CARD_URL)).flush(card(0.04));

      expect((await result)?.cardmarket?.normal.trend).toBe(0.04);
    });

    it('garde une carte 24 h, puis rafraîchit ses prix', async () => {
      const first = service.getCard('sv01-001');
      (await expectRequest(CARD_URL)).flush(card(0.04));
      await first;

      now += TCGDEX_TTL.card - 1;
      expect((await settle(service.getCard('sv01-001')))?.cardmarket?.normal.trend).toBe(0.04);

      now += 1;
      const refreshed = service.getCard('sv01-001');
      (await expectRequest(CARD_URL)).flush(card(0.05));
      expect((await refreshed)?.cardmarket?.normal.trend).toBe(0.05);
    });

    it('hors ligne, sert la carte expirée', async () => {
      const first = service.getCard('sv01-001');
      (await expectRequest(CARD_URL)).flush(card(0.04));
      await first;

      now += 3 * TCGDEX_TTL.card;
      const offline = service.getCard('sv01-001');
      (await expectRequest(CARD_URL)).error(new ProgressEvent('error'), { status: 0 });
      expect((await offline)?.cardmarket?.normal.trend).toBe(0.04);
    });

    it('hors ligne sans cache, rejette l’erreur réseau', async () => {
      const result = service.getCard('sv01-001');
      (await expectRequest(CARD_URL)).error(new ProgressEvent('error'), { status: 0 });
      await expect(result).rejects.toBeInstanceOf(HttpErrorResponse);
    });

    it('rejette une erreur serveur', async () => {
      const result = service.getCard('sv01-001');
      (await expectRequest(CARD_URL)).flush(null, { status: 500, statusText: 'Server Error' });
      await expect(result).rejects.toMatchObject({ status: 500 });
    });

    it('renvoie undefined sur un 404 sans le mettre en cache', async () => {
      const first = service.getCard('inconnue');
      const url = `${TCGDEX_API_URL}/cards/inconnue`;
      (await expectRequest(url)).flush({ status: 404 }, { status: 404, statusText: 'Not Found' });
      expect(await first).toBeUndefined();
      expect(await cache.get(url)).toBeUndefined();

      const second = service.getCard('inconnue');
      (await expectRequest(url)).flush({ status: 404 }, { status: 404, statusText: 'Not Found' });
      expect(await second).toBeUndefined();
    });
  });

  describe('getCardIndex', () => {
    it('appelle /v2/fr/cards et garde la liste 7 jours', async () => {
      const url = `${TCGDEX_API_URL}/cards`;
      const first = service.getCardIndex();
      (await expectRequest(url)).flush([
        { id: 'base1-4', localId: '4', name: 'Dracaufeu' },
        { id: 'sv01-025', localId: '025', name: 'Pikachu', image: '' },
      ]);
      (await expectRequest(TCGDEX_CARTES_ANGLAISES_URL)).flush([]);
      expect(await first).toEqual([
        { id: 'base1-4', localId: '4', name: 'Dracaufeu' },
        { id: 'sv01-025', localId: '025', name: 'Pikachu' },
      ]);

      now += TCGDEX_TTL.cardIndex - 1;
      expect(await settle(service.getCardIndex())).toHaveLength(2);
    });

    const DP1 = { id: 'dp1-1', localId: '1', name: 'Dialga' };
    const EN = 'https://assets.tcgdex.net/en';
    const FR = 'https://assets.tcgdex.net/fr';

    it('prend l’image anglaise d’une carte sans image française, et elle seule', async () => {
      const index = service.getCardIndex();
      (await expectRequest(`${TCGDEX_API_URL}/cards`)).flush([
        DP1,
        { id: 'sv01-025', localId: '025', name: 'Pikachu', image: `${FR}/sv/sv01/025` },
      ]);
      (await expectRequest(TCGDEX_CARTES_ANGLAISES_URL)).flush([
        { ...DP1, image: `${EN}/dp/dp1/1` },
        { id: 'sv01-025', localId: '025', name: 'Pikachu', image: `${EN}/sv/sv01/025` },
      ]);
      expect((await index).map((c) => c.image)).toEqual([`${EN}/dp/dp1/1`, `${FR}/sv/sv01/025`]);
      expect(await settle(service.imageAnglaise('dp1-1'))).toBe(`${EN}/dp/dp1/1`);
      expect(await settle(service.imageAnglaise('sv01-025'))).toBeUndefined();
    });

    it('laisse la carte sans image si la liste anglaise est injoignable, puis réessaie', async () => {
      const index = service.getCardIndex();
      (await expectRequest(`${TCGDEX_API_URL}/cards`)).flush([DP1]);
      (await expectRequest(TCGDEX_CARTES_ANGLAISES_URL)).error(new ProgressEvent('error'));
      expect(await index).toEqual([DP1]);

      const image = service.imageAnglaise('dp1-1');
      (await expectRequest(TCGDEX_CARTES_ANGLAISES_URL)).flush([
        { ...DP1, image: `${EN}/dp/dp1/1` },
      ]);
      expect(await image).toBe(`${EN}/dp/dp1/1`);
    });

    it('prend l’image de pokemontcg.io si TCGdex n’en a aucune', async () => {
      const POSIPI = { id: 'sm3.5-33', localId: '33', name: 'Posipi' };
      const secours = 'https://images.pokemontcg.io/sm35/33';
      const index = service.getCardIndex();
      (await expectRequest(`${TCGDEX_API_URL}/cards`)).flush([POSIPI]);
      (await expectRequest(TCGDEX_CARTES_ANGLAISES_URL)).error(new ProgressEvent('error'));
      expect((await index)[0].image).toBe(secours);

      const image = service.imageAnglaise(POSIPI.id);
      (await expectRequest(TCGDEX_CARTES_ANGLAISES_URL)).flush([POSIPI]);
      expect(await image).toBe(secours);
    });
  });

  describe('findSetsByCode', () => {
    it('cherche le code officiel et le code localisé en majuscules, sans doublon', async () => {
      const result = service.findSetsByCode(' svi ');
      (await expectRequest(`${TCGDEX_API_URL}/sets?abbreviation.official=eq%3ASVI`)).flush(
        SETS.slice(1),
      );
      (await expectRequest(`${TCGDEX_API_URL}/sets?abbreviation.localized=eq%3ASVI`)).flush(
        SETS.slice(1),
      );
      expect((await result).map((s) => s.id)).toEqual(['sv01']);
    });
  });

  describe('getSerieSets', () => {
    it('filtre les extensions sur la série', async () => {
      const result = service.getSerieSets('tcgp');
      (await expectRequest(`${TCGDEX_API_URL}/sets?serie.id=eq%3Atcgp`)).flush([
        { id: 'A1', name: 'Puissance Génétique', cardCount: { total: 286, official: 226 } },
      ]);
      expect((await result).map((s) => s.id)).toEqual(['A1']);
    });
  });
});
