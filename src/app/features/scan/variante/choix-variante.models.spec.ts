import { CollectionCard, VARIANTS } from '../../../data/cartes/collection-card.models';
import { TcgdexVariants } from '../../../data/tcgdex/tcgdex.models';
import {
  EXEMPLAIRES_MAX,
  changerQuantite,
  exemplairesAAjouter,
  libelleAjout,
  quantitesInitiales,
  quantitesPossedees,
  totalExemplaires,
  versionParDefaut,
  versionsAAjouter,
} from './choix-variante.models';

const aucune: TcgdexVariants = { normal: false, reverse: false, holo: false, firstEdition: false };

describe('versions proposées', () => {
  it('ne propose que celles connues de TCGdex, « Édition 1 » en dernier', () => {
    expect(versionsAAjouter({ ...aucune, holo: true, reverse: true })).toEqual(['reverse', 'holo']);
    expect(versionsAAjouter({ ...aucune, firstEdition: true, holo: true })).toEqual([
      'holo',
      'firstEdition',
    ]);
  });

  it('propose tout à la demande, même ce que TCGdex ne connaît pas (ADR 0054)', () => {
    expect(versionsAAjouter({ ...aucune, normal: true }, true)).toEqual([...VARIANTS]);
  });

  it('propose tout quand TCGdex ne connaît aucune finition', () => {
    expect(versionsAAjouter(undefined)).toEqual([...VARIANTS]);
    expect(versionsAAjouter(aucune)).toEqual([...VARIANTS]);
    expect(versionsAAjouter({ ...aucune, firstEdition: true })).toEqual([...VARIANTS]);
  });
});

describe('quantités', () => {
  it('part à un exemplaire : normale, sinon holo, sinon la seule proposée', () => {
    expect(versionParDefaut(['normal', 'reverse', 'holo'])).toBe('normal');
    expect(versionParDefaut(['reverse', 'holo'])).toBe('holo');
    expect(versionParDefaut(['reverse'])).toBe('reverse');
    expect(versionParDefaut([])).toBe('normal');
    expect(quantitesInitiales(['reverse', 'holo'])).toEqual({
      normal: 0,
      reverse: 0,
      holo: 1,
      firstEdition: 0,
    });
  });

  it('reste entre 0 et le maximum', () => {
    const q = quantitesInitiales(['normal']);
    expect(changerQuantite(q, 'normal', 1).normal).toBe(2);
    expect(changerQuantite(q, 'holo', -1).holo).toBe(0);
    expect(changerQuantite({ ...q, normal: EXEMPLAIRES_MAX }, 'normal', 1).normal).toBe(
      EXEMPLAIRES_MAX,
    );
  });

  it('additionne les lignes possédées de chaque version', () => {
    const lignes = [
      { variant: 'normal', quantity: 2 },
      { variant: 'normal', quantity: 1 },
      { variant: 'holo', quantity: 1 },
    ] as CollectionCard[];
    expect(quantitesPossedees(lignes)).toEqual({ normal: 3, reverse: 0, holo: 1, firstEdition: 0 });
  });

  it('ne garde que les versions ajoutées, et les compte', () => {
    const exemplaires = exemplairesAAjouter(VARIANTS, {
      normal: 3,
      reverse: 0,
      holo: 1,
      firstEdition: 0,
    });
    expect(exemplaires).toEqual([
      { variant: 'normal', quantite: 3 },
      { variant: 'holo', quantite: 1 },
    ]);
    expect(totalExemplaires(exemplaires)).toBe(4);
    expect(libelleAjout(4)).toBe('Ajouter 4 cartes');
    expect(libelleAjout(1)).toBe('Ajouter la carte');
  });
});
