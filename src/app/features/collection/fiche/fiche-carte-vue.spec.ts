import { CollectionCard } from '../../../data/cartes/collection-card.models';
import { regrouperParCarte } from '../collection-vue';
import {
  CONDITIONS_COURANTES,
  LIGNES_HISTORIQUE,
  conditionsProposees,
  formaterDate,
  formaterDateLongue,
  historiqueFiche,
  numeroImprime,
  prixFiche,
  prixVersion,
  rangPrix,
  tcgdexIdDeLUrl,
  texteRang,
  texteSuppression,
  urlImageFiche,
  valeurFiche,
  versionsAjoutables,
} from './fiche-carte-vue';

const maintenant = new Date(2026, 11, 23, 10);

function carte(id: string, champs: Partial<CollectionCard> = {}): CollectionCard {
  return {
    id,
    tcgdexId: 'sv03.5-199',
    setId: 'sv03.5',
    localId: '199',
    name: 'Dracaufeu-ex',
    imageUrl: '',
    variant: 'holo',
    quantity: 1,
    addedAt: maintenant,
    estimatedPrice: null,
    priceHistory: [],
    ...champs,
  };
}

const estimation = (eur: number) => ({
  eur,
  source: 'cardmarket' as const,
  fetchedAt: new Date(2026, 11, 15),
});

/** Espaces insécables de `Intl` remplacées, pour lire les montants. */
const net = (texte: string | null) => texte?.replace(/\s/g, ' ') ?? null;

describe('dates de la fiche', () => {
  it('écrit le 1er du mois et omet l’année en cours', () => {
    expect(formaterDate(new Date(2026, 11, 1), maintenant)).toBe('1er décembre');
    expect(formaterDate(new Date(2026, 7, 15), maintenant)).toBe('15 août');
    expect(formaterDate(new Date(2025, 0, 2), maintenant)).toBe('2 janvier 2025');
  });

  it('écrit la date longue avec l’année', () => {
    expect(formaterDateLongue(new Date(2026, 11, 15))).toBe('15 décembre 2026');
  });
});

describe('prix de la fiche', () => {
  it('montre le prix vérifié en priorité', () => {
    const c = carte('a', {
      estimatedPrice: estimation(10),
      verifiedPrice: { eur: 12.5, verifiedAt: new Date(2026, 10, 3) },
    });
    const prix = prixFiche(c, maintenant);
    expect(net(prix.montant)).toBe('12,50 €');
    expect(prix.source).toBe('Prix vérifié le 3 novembre');
  });

  it('sinon l’estimation Cardmarket et sa date', () => {
    const prix = prixFiche(carte('a', { estimatedPrice: estimation(312.43) }), maintenant);
    expect(net(prix.montant)).toBe('312,43 €');
    expect(prix.source).toBe('Prix moyen sur Cardmarket, relevé le 15 décembre');
  });

  it('dit quand il n’y a pas de prix', () => {
    expect(prixFiche(carte('a'), maintenant).montant).toBeNull();
  });

  it('donne le prix unitaire d’une version sur sa ligne', () => {
    expect(net(prixVersion(carte('a', { estimatedPrice: estimation(2) })))).toBe('2,00 € l’une');
    expect(prixVersion(carte('a'))).toBe('Prix inconnu');
  });

  it('additionne toutes les versions quand il y a plusieurs exemplaires', () => {
    const [groupe] = regrouperParCarte([
      carte('a_normal', { variant: 'normal', quantity: 2, estimatedPrice: estimation(1.5) }),
      carte('a_reverse', { variant: 'reverse', estimatedPrice: estimation(4) }),
    ]);
    expect(valeurFiche(groupe, maintenant)).toEqual({
      montant: expect.stringContaining('7,00'),
      source: 'Pour tes 3 exemplaires',
    });
  });

  it('signale les versions sans prix dans la valeur totale', () => {
    const [groupe] = regrouperParCarte([
      carte('a_normal', { variant: 'normal', estimatedPrice: estimation(1) }),
      carte('a_first', { variant: 'firstEdition' }),
    ]);
    expect(valeurFiche(groupe, maintenant).source).toBe(
      'Pour tes 2 exemplaires, sans les versions au prix inconnu',
    );
    const [sansPrix] = regrouperParCarte([carte('b', { quantity: 2 })]);
    expect(valeurFiche(sansPrix, maintenant).montant).toBeNull();
  });

  it('garde le prix unitaire et sa source pour un seul exemplaire', () => {
    const [groupe] = regrouperParCarte([carte('a', { estimatedPrice: estimation(3) })]);
    expect(valeurFiche(groupe, maintenant).source).toContain('Prix moyen sur Cardmarket');
  });

  it('montre les derniers changements de prix, le plus récent d’abord', () => {
    const priceHistory = Array.from({ length: 8 }, (_, i) => ({
      eur: i + 1,
      date: new Date(2026, 10, i + 1),
    }));
    const lignes = historiqueFiche(carte('a', { priceHistory }), maintenant);
    expect(lignes).toHaveLength(LIGNES_HISTORIQUE);
    expect(lignes[0]).toEqual({ date: '8 novembre', montant: expect.stringContaining('8,00') });
    expect(lignes.at(-1)?.date).toBe('4 novembre');
  });
});

describe('rang de prix', () => {
  const cartes = regrouperParCarte([
    carte('a', { tcgdexId: 'a', estimatedPrice: estimation(50) }),
    carte('b', { tcgdexId: 'b', estimatedPrice: estimation(20) }),
    carte('c', { tcgdexId: 'c', estimatedPrice: estimation(20) }),
    carte('d', { tcgdexId: 'd' }),
    carte('e', { tcgdexId: 'e', estimatedPrice: estimation(5), verifiedPrice: { eur: 80, verifiedAt: maintenant } }),
    carte('b_reverse', { tcgdexId: 'b', variant: 'reverse', estimatedPrice: estimation(1) }),
  ]);

  it('classe au prix affiché, ex aequo compris, sans compter les cartes sans prix', () => {
    expect(rangPrix(cartes[4], cartes)).toBe(1);
    expect(rangPrix(cartes[0], cartes)).toBe(2);
    expect(rangPrix(cartes[1], cartes)).toBe(3);
    expect(rangPrix(cartes[2], cartes)).toBe(3);
    expect(rangPrix(cartes[3], cartes)).toBeNull();
  });

  it('se dit en mots dans le top 10 seulement', () => {
    expect(texteRang(1)).toBe('la plus chère');
    expect(texteRang(3)).toBe('la 3e plus chère');
    expect(texteRang(11)).toBeNull();
    expect(texteRang(null)).toBeNull();
  });
});

describe('choix proposés', () => {
  it('propose d’ajouter les versions connues de TCGdex pas encore possédées', () => {
    const tcgdex = { normal: true, reverse: true, holo: false, firstEdition: false };
    expect(versionsAjoutables(['holo'], tcgdex)).toEqual(['normal', 'reverse']);
    expect(versionsAjoutables(['normal'], tcgdex)).toEqual(['reverse']);
    expect(versionsAjoutables(['normal', 'reverse'], tcgdex)).toEqual([]);
  });

  it('propose toutes les autres versions sans TCGdex', () => {
    expect(versionsAjoutables(['normal'], undefined)).toEqual(['reverse', 'holo', 'firstEdition']);
  });

  it('montre d’abord les états courants, tous sur demande ou si la carte en a un autre', () => {
    expect(conditionsProposees(undefined, false)).toEqual(CONDITIONS_COURANTES);
    expect(conditionsProposees('good', false)).toEqual(CONDITIONS_COURANTES);
    expect(conditionsProposees('excellent', false)).toHaveLength(7);
    expect(conditionsProposees(undefined, true)).toHaveLength(7);
  });
});

describe('textes de confirmation', () => {
  it('rassure l’enfant avant de retirer une carte', () => {
    expect(texteSuppression({ name: 'Pikachu', quantity: 1, variant: 'normal' }, true)).toMatchObject({
      titre: 'Retirer Pikachu ?',
      texte: expect.stringContaining('Elle disparaîtra de ta collection.'),
    });
    expect(texteSuppression({ name: 'Pikachu', quantity: 3, variant: 'normal' }, true).texte).toContain(
      'Tes 3 exemplaires disparaîtront',
    );
  });

  it('nomme la version quand la carte en a d’autres', () => {
    expect(texteSuppression({ name: 'Pikachu', quantity: 1, variant: 'reverse' }, false).titre).toBe(
      'Retirer Pikachu en Reverse ?',
    );
  });
});

describe('image de la fiche', () => {
  it('prend la grande image TCGdex', () => {
    const base = 'https://assets.tcgdex.net/fr/sv/sv03.5/199';
    expect(urlImageFiche(base)).toBe(`${base}/high.webp`);
    expect(urlImageFiche(`${base}/low.png`)).toBe(`${base}/high.png`);
    expect(urlImageFiche('')).toBeNull();
  });
});

describe('tcgdexId de l’URL', () => {
  it('reconnaît un ancien lien vers une version', () => {
    expect(tcgdexIdDeLUrl('sv03.5-199_reverse')).toBe('sv03.5-199');
    expect(tcgdexIdDeLUrl('base1-4_firstEdition')).toBe('base1-4');
  });

  it('garde un tcgdexId tel quel', () => {
    expect(tcgdexIdDeLUrl('sv03.5-199')).toBe('sv03.5-199');
    expect(tcgdexIdDeLUrl('_holo')).toBe('_holo');
  });
});

describe('numéro imprimé', () => {
  it('ajoute le nombre officiel de cartes à un numéro en chiffres', () => {
    expect(numeroImprime('199', 165)).toBe('n° 199/165');
    expect(numeroImprime('TG05', 30)).toBe('n° TG05');
    expect(numeroImprime('58', undefined)).toBe('n° 58');
  });
});
