import { TcgdexVariants } from '../../../data/tcgdex/tcgdex.models';
import {
  FINITIONS,
  finitionParDefaut,
  varianteChoisie,
  variantesProposees,
} from './choix-variante.models';

const aucune: TcgdexVariants = { normal: false, reverse: false, holo: false, firstEdition: false };

describe('versions proposées', () => {
  it('ne propose que les finitions connues de TCGdex, dans l’ordre normale, reverse, holo', () => {
    expect(variantesProposees({ ...aucune, holo: true, reverse: true })).toEqual({
      finitions: ['reverse', 'holo'],
      editionUn: false,
    });
  });

  it('montre « Édition 1 » seulement quand la carte en a une', () => {
    expect(variantesProposees({ ...aucune, holo: true, firstEdition: true })).toEqual({
      finitions: ['holo'],
      editionUn: true,
    });
    expect(variantesProposees({ ...aucune, normal: true }).editionUn).toBe(false);
  });

  it('propose tout quand TCGdex ne dit rien de la carte', () => {
    expect(variantesProposees(undefined)).toEqual({ finitions: [...FINITIONS], editionUn: true });
  });

  it('propose tout quand TCGdex ne connaît aucune finition, même avec « Édition 1 »', () => {
    expect(variantesProposees(aucune)).toEqual({ finitions: [...FINITIONS], editionUn: true });
    expect(variantesProposees({ ...aucune, firstEdition: true }).finitions).toEqual([...FINITIONS]);
  });
});

describe('finition choisie d’avance', () => {
  it('prend la normale quand elle existe', () => {
    expect(finitionParDefaut(['normal', 'reverse'])).toBe('normal');
    expect(finitionParDefaut(['normal', 'reverse', 'holo'])).toBe('normal');
  });

  it('prend la holo d’une carte rare plutôt que sa reverse', () => {
    expect(finitionParDefaut(['reverse', 'holo'])).toBe('holo');
  });

  it('prend la seule proposée', () => {
    expect(finitionParDefaut(['reverse'])).toBe('reverse');
  });

  it('se rabat sur la normale sans proposition', () => {
    expect(finitionParDefaut([])).toBe('normal');
  });
});

describe('variante enregistrée', () => {
  it('est la finition quand « Édition 1 » n’est pas cochée', () => {
    expect(varianteChoisie('holo', false)).toBe('holo');
    expect(varianteChoisie('reverse', false)).toBe('reverse');
  });

  it('est « Édition 1 » quand la case est cochée, quelle que soit la finition', () => {
    expect(varianteChoisie('holo', true)).toBe('firstEdition');
    expect(varianteChoisie('normal', true)).toBe('firstEdition');
  });
});
