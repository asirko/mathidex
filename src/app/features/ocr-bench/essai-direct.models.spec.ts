import { Expected } from './bench-scoring';
import { Evaluation, LectureEssai, bilan, codesAttendus, etiquettes, evaluer } from './essai-direct.models';

const ATTENDU: Expected = { name: 'Salamèche', localId: '033', total: 182, codes: ['DRI'] };

function lecture(partiel: Partial<LectureEssai> = {}): LectureEssai {
  return {
    parsed: {
      number: { localId: '033', total: '182', number: 33, totalNumber: 182 },
      setCode: 'DR',
      name: null,
    },
    detectee: true,
    texteNom: 'PV Salameche 60',
    texteBas: '033/182',
    texteCode: 'DR',
    candidats: ['sv10-012', 'sv10-033'],
    ms: 812.4,
    ...partiel,
  };
}

describe('codesAttendus', () => {
  it('note le code seulement pour les séries à cartouche', () => {
    expect(codesAttendus('sv', ['DRI'])).toEqual(['DRI']);
    expect(codesAttendus('swsh', ['SSH'])).toEqual([]);
    expect(codesAttendus(null, ['X'])).toEqual([]);
  });
});

describe('evaluer', () => {
  const date = new Date('2026-12-24T15:30:00Z');

  it('compare la lecture à la bonne carte', () => {
    const e = evaluer({
      lecture: lecture(),
      tcgdexId: 'sv10-033',
      attendu: ATTENDU,
      commentaire: '  reflet sur le nom ',
      version: '1.2.3',
      date,
    });
    expect(e).toMatchObject({
      tcgdexId: 'sv10-033',
      date: '2026-12-24T15:30:00.000Z',
      attendu: { nom: 'Salamèche', numero: '033/182', code: 'DRI' },
      lu: { nom: null, numero: '033/182', code: 'DR' },
      score: { number: true, code: false, name: false, nameInText: true },
      rang: 2,
      ms: 812,
      commentaire: 'reflet sur le nom',
    });
  });

  it('carte introuvable : ni score ni rang', () => {
    const e = evaluer({
      lecture: lecture(),
      tcgdexId: null,
      attendu: null,
      commentaire: '',
      version: '1',
      date,
    });
    expect(e.score).toBeNull();
    expect(e.rang).toBeNull();
    expect(e.attendu).toBeNull();
  });

  it('bonne carte absente des candidats : pas de rang', () => {
    const e = evaluer({
      lecture: lecture({ candidats: [] }),
      tcgdexId: 'sv10-033',
      attendu: ATTENDU,
      commentaire: '',
      version: '1',
      date,
    });
    expect(e.rang).toBeNull();
  });
});

describe('bilan', () => {
  const avec = (score: Evaluation['score'], rang: number | null): Evaluation =>
    ({ score, rang }) as Evaluation;

  it('compte les réussites, sans les cartes introuvables ni les codes non notés', () => {
    const b = bilan([
      avec({ number: true, code: null, name: false, nameInText: true }, 1),
      avec({ number: false, code: true, name: true, nameInText: true }, null),
      avec(null, null),
    ]);
    expect(b).toEqual({
      essais: 3,
      nom: { ok: 1, total: 2 },
      nomDansTexte: { ok: 2, total: 2 },
      numero: { ok: 1, total: 2 },
      code: { ok: 1, total: 1 },
      premiere: { ok: 1, total: 2 },
      dansLes3: { ok: 1, total: 2 },
    });
  });
});

describe('etiquettes', () => {
  it('ajoute les photos enregistrées dont la carte est connue', () => {
    expect(
      etiquettes({ 'a.jpg': 'sv10-001' }, [
        { photo: 'BANC-1.jpg', tcgdexId: 'sv10-033' } as Evaluation,
        { photo: 'BANC-2.jpg', tcgdexId: null } as Evaluation,
      ]),
    ).toEqual({ 'a.jpg': 'sv10-001', 'BANC-1.jpg': 'sv10-033' });
  });
});
