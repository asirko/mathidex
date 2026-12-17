import { describe, expect, it } from 'vitest';
import { editDistance, nameInText, normalizeName, score } from './bench-scoring';

describe('normalizeName', () => {
  it('ignore accents, casse et ponctuation', () => {
    expect(normalizeName('Dracaufeu-ex')).toBe(normalizeName('dracaufeu ex'));
    expect(normalizeName('Salamèche')).toBe('salameche');
    expect(normalizeName("Suppression d'Énergie")).toBe('suppressiondenergie');
  });
});

describe('score', () => {
  const expected = { name: 'Pomdepik', localId: '004', total: 193, codes: ['PAL', 'EAP'] };

  it('valide une lecture correcte', () => {
    expect(
      score(
        {
          number: { localId: '004', total: '193', number: 4, totalNumber: 193 },
          setCode: 'PAL',
          name: 'Pomdepik',
        },
        expected,
      ),
    ).toEqual({ number: true, nameInText: false, code: true, name: true });
  });

  it('signale chaque champ faux', () => {
    expect(
      score(
        {
          number: { localId: '04', total: '198', number: 4, totalNumber: 198 },
          setCode: 'PAR',
          name: null,
        },
        expected,
      ),
    ).toEqual({ number: false, nameInText: false, code: false, name: false });
  });

  it("ne note pas le code d'une vieille carte", () => {
    const old = { name: 'Pikachu', localId: '58', total: 102, codes: [] };
    expect(
      score(
        {
          number: { localId: '58', total: '102', number: 58, totalNumber: 102 },
          setCode: null,
          name: 'Pikachu',
        },
        old,
      ).code,
    ).toBeNull();
  });
});

describe('nameInText', () => {
  it('retrouve un nom mal lu à une ou deux lettres près', () => {
    expect(nameInText('Pokémon de base\nPilachu AN', 'Pikachu')).toBe(true);
    expect(nameInText('3 4e Dracanfeu T AN', 'Dracaufeu')).toBe(true);
    expect(nameInText('yl Etouraptor nw', 'Étouraptor')).toBe(true);
  });

  it('ne retrouve pas un nom absent', () => {
    expect(nameInText('Évolution de Reptincel', 'Pikachu')).toBe(false);
  });
});

describe('editDistance', () => {
  it('compte les modifications', () => {
    expect(editDistance('pikachu', 'pilsachu')).toBe(2);
    expect(editDistance('abc', 'abc')).toBe(0);
  });
});
