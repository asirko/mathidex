import { CollectionCard } from '../../../data/cartes/collection-card.models';
import { enCentimes, versEntreeTresor, versLigneTresor } from './entree-tresor';

function carte(partiel: Partial<CollectionCard> = {}): CollectionCard {
  return {
    id: 'doc-1',
    tcgdexId: 'sv03.5-006',
    setId: 'sv03.5',
    localId: '006',
    name: 'Dracaufeu',
    imageUrl: 'https://assets.tcgdex.net/fr/sv/sv03.5/006',
    variant: 'holo',
    quantity: 2,
    addedAt: new Date(2026, 10, 1),
    estimatedPrice: { eur: 12.3, source: 'cardmarket', fetchedAt: new Date(2026, 11, 20) },
    priceHistory: [
      { eur: 10.1, date: new Date(2026, 10, 1) },
      { eur: 12.3, date: new Date(2026, 11, 20) },
    ],
    details: { category: 'Pokémon', rarity: 'Rare', types: ['Feu', 'Dragon'] },
    ...partiel,
  };
}

describe('enCentimes', () => {
  it('arrondit au centime, sans erreur de virgule flottante', () => {
    expect(enCentimes(0.1 + 0.2)).toBe(30);
    expect(enCentimes(12.345)).toBe(1235);
    expect(enCentimes(0)).toBe(0);
  });
});

describe('versLigneTresor', () => {
  it('ne garde que des valeurs simples : nombres, chaînes, centimes, millisecondes', () => {
    const ligne = versLigneTresor(carte());
    expect(ligne).toEqual({
      id: 'doc-1',
      tcgdexId: 'sv03.5-006',
      nom: 'Dracaufeu',
      setId: 'sv03.5',
      localId: '006',
      imageUrl: 'https://assets.tcgdex.net/fr/sv/sv03.5/006',
      variant: 'holo',
      quantite: 2,
      ajouteeLe: new Date(2026, 10, 1).getTime(),
      prix: 1230,
      estimation: 1230,
      prixVerifie: null,
      verifieLe: null,
      datesHistorique: [new Date(2026, 10, 1).getTime(), new Date(2026, 11, 20).getTime()],
      prixHistorique: [1010, 1230],
      rarete: 'Rare',
      type: 'Feu',
    });
    // Recopiable vers un worker : aucun objet Date ni prototype particulier.
    expect(structuredClone(ligne)).toEqual(ligne);
    expect(JSON.parse(JSON.stringify(ligne))).toEqual(ligne);
  });

  it("prend le prix d'affichage : le prix vérifié prime sur l'estimation", () => {
    const verifiedAt = new Date(2026, 11, 10);
    const ligne = versLigneTresor(carte({ verifiedPrice: { eur: 15, verifiedAt } }));
    expect(ligne.prix).toBe(1500);
    expect(ligne.estimation).toBe(1230);
    expect(ligne.prixVerifie).toBe(1500);
    expect(ligne.verifieLe).toBe(verifiedAt.getTime());
  });

  it('sans prix (Édition 1 sans Cardmarket) : prix et estimation nuls', () => {
    const ligne = versLigneTresor(
      carte({ variant: 'firstEdition', estimatedPrice: null, priceHistory: [] }),
    );
    expect(ligne.prix).toBeNull();
    expect(ligne.estimation).toBeNull();
    expect(ligne.datesHistorique).toEqual([]);
  });

  it("une carte sans type est rangée sous sa catégorie ; sans détails, rien n'est connu", () => {
    const dresseur = carte({ details: { category: 'Dresseur', rarity: null, types: [] } });
    expect(versLigneTresor(dresseur).type).toBe('Dresseur');
    expect(versLigneTresor(dresseur).rarete).toBeNull();
    const sansDetails = versLigneTresor(carte({ details: undefined }));
    expect(sansDetails.type).toBeNull();
    expect(sansDetails.rarete).toBeNull();
  });

  it("remet l'historique dans l'ordre des dates s'il ne l'est pas", () => {
    const ligne = versLigneTresor(
      carte({
        priceHistory: [
          { eur: 3, date: new Date(2026, 11, 3) },
          { eur: 1, date: new Date(2026, 11, 1) },
          { eur: 2, date: new Date(2026, 11, 2) },
        ],
      }),
    );
    expect(ligne.prixHistorique).toEqual([100, 200, 300]);
    expect(ligne.datesHistorique).toEqual([
      new Date(2026, 11, 1).getTime(),
      new Date(2026, 11, 2).getTime(),
      new Date(2026, 11, 3).getTime(),
    ]);
  });
});

describe('versEntreeTresor', () => {
  it("convertit chaque carte et l'instant du calcul", () => {
    const maintenant = new Date(2026, 11, 26, 12);
    const entree = versEntreeTresor([carte(), carte({ id: 'doc-2' })], maintenant);
    expect(entree.maintenant).toBe(maintenant.getTime());
    expect(entree.lignes.map((l) => l.id)).toEqual(['doc-1', 'doc-2']);
  });
});
