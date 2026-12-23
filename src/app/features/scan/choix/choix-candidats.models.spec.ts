import { buildCardIndex } from '../matching/card-index';
import { rankCandidates } from '../matching/candidate-ranking';
import { FIXTURE_CARDS, FIXTURE_POCKET_SETS, FIXTURE_SETS } from '../matching/card-index.fixture';
import { requeteCandidats, vignetteCandidat } from './choix-candidats.models';

const index = buildCardIndex(FIXTURE_CARDS, FIXTURE_SETS, { excluded: FIXTURE_POCKET_SETS });
const numero4 = { localId: '4', total: '102', number: 4, totalNumber: 102 };

describe('vignette d’un candidat', () => {
  it('donne le nom de l’extension et le numéro imprimé, avec le total', () => {
    const [premier] = rankCandidates(index, { name: 'Dracaufeu', number: numero4, setCode: null });
    const vignette = vignetteCandidat(premier);
    expect(vignette.carte.id).toBe('base1-4');
    expect(vignette.extension).toBe('Set de Base');
    expect(vignette.numero).toBe('4/102');
  });

  it('prend l’image basse définition de TCGdex, ou rien si TCGdex n’en a pas', () => {
    const [candidat] = rankCandidates(index, { name: 'Dracaufeu', number: numero4, setCode: null });
    const avec = vignetteCandidat({
      ...candidat,
      card: { ...candidat.card, image: 'https://assets.tcgdex.net/fr/base/base1/4' },
    });
    expect(avec.image).toBe('https://assets.tcgdex.net/fr/base/base1/4/low.webp');
    expect(vignetteCandidat({ ...candidat, card: { ...candidat.card, image: undefined } }).image)
      .toBeUndefined();
  });

  it('montre le numéro seul quand le total de l’extension est inconnu', () => {
    const [candidat] = rankCandidates(index, { name: 'Dracaufeu', number: numero4, setCode: null });
    expect(vignetteCandidat({ ...candidat, set: { ...candidat.set, official: 0 } }).numero).toBe('4');
  });
});

describe('requête de candidats à partir d’une lecture', () => {
  it('garde ce que le parser a lu et ajoute le texte du nom et l’année du copyright', () => {
    const lu = { name: 'Dracaufeu', number: numero4, setCode: null };
    expect(requeteCandidats(lu, '  Dracaufeu PV120 \n', '4/102 ©1995, 96, 98 Nintendo')).toEqual({
      ...lu,
      nameText: 'Dracaufeu PV120',
      copyrightYear: 1995,
    });
  });

  it('n’a pas d’année quand le copyright n’est pas lu', () => {
    const lu = { name: null, number: null, setCode: 'SVI' };
    expect(requeteCandidats(lu, '', 'SVI FR').copyrightYear).toBeNull();
  });
});
