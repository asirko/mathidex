import { CollectionCard } from '../../../data/cartes/collection-card.models';
import { calculerTresor } from '../calculs/calcul-tresor';
import { EntreeTresor, versEntreeTresor } from '../calculs/entree-tresor';
import { genererCollection } from '../banc/collection-generee';
import {
  LIGNES_PAR_TRANCHE,
  aTransferer,
  depuisColonnes,
  versEntreeColonnes,
  versEntreeColonnesParTranches,
} from './entree-colonnes';

const maintenant = new Date(2026, 11, 26, 12);

/** Les historiques reçus sont des vues sur les colonnes : en tableaux pour comparer. */
function enTableaux(entree: EntreeTresor): EntreeTresor {
  return {
    ...entree,
    lignes: entree.lignes.map((l) => ({
      ...l,
      datesHistorique: Array.from(l.datesHistorique),
      prixHistorique: Array.from(l.prixHistorique),
    })),
  };
}

function carte(champs: Partial<CollectionCard> = {}): CollectionCard {
  return {
    id: 'l1',
    tcgdexId: 'sv01-001',
    setId: 'sv01',
    localId: '001',
    name: 'Bulbizarre',
    imageUrl: 'https://exemple/img',
    variant: 'reverse',
    quantity: 2,
    addedAt: new Date(2026, 0, 3),
    estimatedPrice: { eur: 1.1, source: 'cardmarket', fetchedAt: new Date(2026, 11, 1) },
    priceHistory: [],
    ...champs,
  };
}

describe('entrée en colonnes', () => {
  it('redonne exactement les lignes de versEntreeTresor', () => {
    const cartes = genererCollection(500, maintenant);
    expect(enTableaux(depuisColonnes(versEntreeColonnes(cartes, maintenant)))).toEqual(
      versEntreeTresor(cartes, maintenant),
    );
  });

  it('garde les null, les détails absents et trie un historique dans le désordre', () => {
    const cartes = [
      carte({
        estimatedPrice: null,
        verifiedPrice: { eur: 3.3, verifiedAt: new Date(2026, 5, 1) },
        priceHistory: [
          { eur: 2, date: new Date(2026, 3, 1) },
          { eur: 1, date: new Date(2026, 1, 1) },
        ],
      }),
      carte({ id: 'l2', details: { category: 'Dresseur', rarity: null, types: [] } }),
      carte({ id: 'l3', details: { category: null, rarity: 'Rare', types: ['Feu', 'Eau'] } }),
    ];
    const lignes = enTableaux(depuisColonnes(versEntreeColonnes(cartes, maintenant))).lignes;
    expect(lignes).toEqual(versEntreeTresor(cartes, maintenant).lignes);
    expect(lignes[0].datesHistorique).toEqual([new Date(2026, 1, 1).getTime(), new Date(2026, 3, 1).getTime()]);
    expect(lignes[0].estimation).toBeNull();
    expect(lignes[1]).toMatchObject({ rarete: null, type: 'Dresseur' });
    expect(lignes[2]).toMatchObject({ rarete: 'Rare', type: 'Feu' });
  });

  it('gère une collection vide et une seule ligne', () => {
    expect(depuisColonnes(versEntreeColonnes([], maintenant)).lignes).toEqual([]);
    const une = [carte({ imageUrl: '' })];
    expect(enTableaux(depuisColonnes(versEntreeColonnes(une, maintenant)))).toEqual(versEntreeTresor(une, maintenant));
  });

  it('se transfère sans copie et donne le même trésor', () => {
    const cartes = genererCollection(300, maintenant);
    const colonnes = versEntreeColonnes(cartes, maintenant);
    const recue = structuredClone(colonnes, { transfer: aTransferer(colonnes) });
    expect(colonnes.datesHistorique.length).toBe(0);
    expect(calculerTresor(depuisColonnes(recue))).toEqual(
      calculerTresor(versEntreeTresor(cartes, maintenant)),
    );
  });
});

describe('versEntreeColonnesParTranches', () => {
  it("rend la main entre les tranches et donne le même résultat d'un coup", async () => {
    const cartes = genererCollection(2500, maintenant);
    let cessions = 0;
    const colonnes = await versEntreeColonnesParTranches(cartes, maintenant, async () => {
      cessions++;
    });
    // Une cession après la préparation des colonnes, puis une entre chaque tranche.
    expect(cessions).toBe(Math.ceil(2500 / LIGNES_PAR_TRANCHE));
    expect(colonnes).toEqual(versEntreeColonnes(cartes, maintenant));
  });
});
