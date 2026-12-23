import { describe, expect, it } from 'vitest';
import {
  parseBadgeCode,
  parseBottomText,
  parseCardName,
  parseCardNumber,
  parseCopyrightYear,
  parseNumberLine,
  parseSetCode,
  voteBadgeCode,
} from './card-text-parser';

describe('parseCardNumber', () => {
  it('lit un numéro de carte récente', () => {
    expect(parseCardNumber('G PAL FR 001/193')).toEqual({
      localId: '001',
      total: '193',
      number: 1,
      totalNumber: 193,
    });
  });

  it('lit un numéro de vieille carte au milieu du texte', () => {
    expect(parseCardNumber('Illus. Mitsuhiro Arita  58/102 ●')).toMatchObject({
      localId: '58',
      total: '102',
    });
  });

  it('tolère les espaces autour de la barre oblique', () => {
    expect(parseCardNumber('SVI FR 025 / 198')).toMatchObject({ localId: '025', total: '198' });
  });

  it('corrige les confusions OCR courantes (O→0, l→1, S→5, B→8)', () => {
    expect(parseCardNumber('O58/1O2')).toMatchObject({ localId: '058', total: '102' });
    expect(parseCardNumber('l25/l98')).toMatchObject({ localId: '125', total: '198' });
    expect(parseCardNumber('S/1B')).toBeNull(); // aucun vrai chiffre : on ne devine pas
    expect(parseCardNumber('4S/1B2')).toMatchObject({ localId: '45', total: '182' });
  });

  it('accepte un numéro secret supérieur au total', () => {
    expect(parseCardNumber('MEW FR 201/165')).toMatchObject({ localId: '201', total: '165' });
  });

  it('lit les numéros de galerie (TG, GG)', () => {
    expect(parseCardNumber('BRS FR TG05/TG30')).toMatchObject({ localId: 'TG05', total: 'TG30' });
  });

  it('préfère le candidat qui contient le plus de vrais chiffres', () => {
    expect(parseCardNumber('lS/OO 12/64')).toMatchObject({ localId: '12', total: '64' });
  });

  it('renvoie null sans numéro', () => {
    expect(parseCardNumber('Nintendo Creatures GAMEFREAK')).toBeNull();
    expect(parseCardNumber('')).toBeNull();
  });
});

describe('parseSetCode', () => {
  it('lit le code suivi de la langue', () => {
    expect(parseSetCode('G PAL FR 001/193')).toBe('PAL');
    expect(parseSetCode('H TEF FR 012/162')).toBe('TEF');
  });

  it('lit le code collé au numéro sans mention de langue', () => {
    expect(parseSetCode('E BST 054/163')).toBe('BST');
  });

  it("lit un code collé à la langue quand l'OCR a perdu les espaces", () => {
    expect(parseSetCode('GPALFR004/193')).toBe('PAL');
    expect(parseSetCode('SVIFR025/198')).toBe('SVI');
  });

  it('renvoie null pour une vieille carte sans code', () => {
    expect(parseSetCode('58/102')).toBeNull();
    expect(parseSetCode('Illus. Ken Sugimori 4/102')).toBeNull();
  });

  it('ignore la lettre de règlement et la langue', () => {
    expect(parseSetCode('G FR 001/193')).toBeNull();
  });
});

describe('parseBadgeCode', () => {
  it.each([
    ['PAL FR', 'PAL'],
    ['MEG FR\n', 'MEG'],
    ['PALFR', 'PAL'],
    ['IPALFR', 'PAL'],
    ['SVI', 'SVI'],
    ['DRI ER', 'DRI'],
    ['I DRI FR', 'DRI'],
  ])('« %s » → %s', (text, code) => {
    expect(parseBadgeCode(text)).toBe(code);
  });

  it.each(['', 'FR', 'I I', '004/193'])('rien de lisible dans « %s »', (text) => {
    expect(parseBadgeCode(text)).toBeNull();
  });
});

describe('voteBadgeCode', () => {
  it('retient le code le plus lu', () => {
    expect(voteBadgeCode(['TE', 'TEF', 'TEF'])).toBe('TEF');
    expect(voteBadgeCode(['JIG', 'JTG', 'JTGA'])).toBe('JTG');
  });

  it('préfère la première lecture à égalité', () => {
    expect(voteBadgeCode(['PFL', 'PEL', ''])).toBe('PFL');
    expect(voteBadgeCode(['', 'SVI', 'SV'])).toBe('SVI');
  });

  it('renvoie null sans aucun code lisible', () => {
    expect(voteBadgeCode(['', 'AA', 'M'])).toBeNull();
  });
});

describe('parseCardName', () => {
  it('extrait le nom et ignore les PV', () => {
    expect(parseCardName('Salamèche PV 70')).toBe('Salamèche');
    expect(parseCardName('Dracaufeu  120 PV')).toBe('Dracaufeu');
  });

  it('retire un « PV » coupé en bord de zone', () => {
    expect(parseCardName('Dracaufeu Pp')).toBe('Dracaufeu');
    expect(parseCardName('Pikachu ex P')).toBe('Pikachu ex');
    expect(parseCardName("Dracaufeu P'")).toBe('Dracaufeu');
    expect(parseCardName('Pikachu V')).toBe('Pikachu V');
  });

  it('garde les suffixes et les apostrophes', () => {
    expect(parseCardName('Pikachu ex PV 200')).toBe('Pikachu ex');
    expect(parseCardName("Farfetch'd PV 50")).toBe("Farfetch'd");
  });

  it('choisit la ligne la plus plausible', () => {
    expect(parseCardName('BASE\nPokémon de base\nBulbizarre PV 40\n')).toBe('Bulbizarre');
    expect(parseCardName('Niv. 12\nRonflex')).toBe('Ronflex');
  });

  it("ignore le texte d'évolution des vieilles cartes", () => {
    expect(parseCardName('Évolution de Reptincel Placez Dracaufeu sur\nDracaufeu 120 PV')).toBe(
      'Dracaufeu',
    );
    expect(parseCardName('Pokémon de base\nPikachu 40 PV')).toBe('Pikachu');
  });

  it('écarte le bruit autour du nom', () => {
    expect(parseCardName('yl Etouraptor nw')).toBe('Etouraptor');
    expect(parseCardName('VIVEAU 1\nmame Wirovent')).toBe('Wirovent');
    expect(parseCardName('Dracaufeu obscur PV 80')).toBe('Dracaufeu obscur');
  });

  it('renvoie null sans nom plausible', () => {
    expect(parseCardName('PV 60 ~ ;')).toBeNull();
    expect(parseCardName('')).toBeNull();
  });
});

describe('parseBottomText', () => {
  it('combine numéro et code', () => {
    expect(parseBottomText('G PAL FR 001/193')).toEqual({
      number: { localId: '001', total: '193', number: 1, totalNumber: 193 },
      setCode: 'PAL',
    });
  });
});

describe('parseCopyrightYear', () => {
  it('garde l’année la plus récente du copyright', () => {
    expect(parseCopyrightYear('©1995. 96, 98 Nincendo. Creatures. ©1999 Wizards')).toBe(1999);
    expect(parseCopyrightYear('Mus. Sumiyoshi Kizuki D 1995-2001 Nince')).toBe(2001);
    expect(parseCopyrightYear('©2023 Pokémon / Nintendo / Creatures / GAME FREAK')).toBe(2023);
  });

  it('déduit l’époque Wizards sans année lisible', () => {
    expect(parseCopyrightYear('GAMEFREAK ©19 Wizards.')).toBe(2003);
  });

  it('ignore les nombres qui ne sont pas des années', () => {
    expect(parseCopyrightYear('NIV.12 No. 25 58/102 PV 120 12345')).toBeNull();
    expect(parseCopyrightYear('')).toBeNull();
  });
});

describe('parseNumberLine', () => {
  it('lit un numéro bien formé', () => {
    expect(parseNumberLine('| 033/182 @')?.localId).toBe('033');
  });

  it('tolère une barre lue comme une virgule ou un trait', () => {
    expect(parseNumberLine('X 173,182 00')).toMatchObject({ localId: '173', total: '182' });
    expect(parseNumberLine('045|182 ◆')).toMatchObject({ localId: '045', total: '182' });
  });

  it('coupe un numéro collé dont la barre est lue « 7 » ou « 1 »', () => {
    expect(parseNumberLine('[0457182100')).toBeNull(); // trop de chiffres : ambigu
    expect(parseNumberLine('10457182 OO')).toBeNull();
    expect(parseNumberLine('0457182 ◆')).toMatchObject({ localId: '045', total: '182' });
    expect(parseNumberLine('1131182')).toMatchObject({ localId: '113', total: '182' });
  });

  it('ne trouve rien sans numéro', () => {
    expect(parseNumberLine('HYOGONOSUKE')).toBeNull();
  });

  it('ignore les années du copyright des vieilles cartes (« ©1995, 96, 98 »)', () => {
    expect(parseNumberLine('©1995, 96, 98 Nincendo. Creatures.')).toBeNull();
    expect(parseNumberLine('Mus. Arita ©1995. 96. 98 Nintendo')).toBeNull();
    expect(parseNumberLine('©1995, 96/98 Nintendo')).toBeNull();
    expect(parseNumberLine('©1995 96/98 Nintendo')).toBeNull();
    expect(parseNumberLine('rr! ww 995. 96/98')).toBeNull();
    expect(parseNumberLine('© 96/98 Nintendo')).toBeNull();
    expect(parseNumberLine('NIV.12 No. 25 58/102')).toMatchObject({ localId: '58' });
    expect(parseNumberLine('No. 25 58/102 ©1995, 96, 98 Nintendo')).toMatchObject({
      localId: '58',
      total: '102',
    });
    expect(parseNumberLine('©1995, 96, 98 Nintendo 25,102')).toMatchObject({
      localId: '25',
      total: '102',
    });
  });
});
