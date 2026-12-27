import { CollectionCard } from '../../../data/cartes/collection-card.models';
import { JOUR_MS, SEMAINE_MS, calculerTresor, cleMois, cleMoisRapide } from './calcul-tresor';
import { versEntreeTresor } from './entree-tresor';

const MAINTENANT = new Date(2026, 11, 26, 12);
const ilYa = (jours: number) => new Date(MAINTENANT.getTime() - jours * JOUR_MS);

let compteur = 0;

/** Carte au prix constant `eur` depuis son ajout (il y a 60 jours par défaut). */
function carte(eur: number | null, partiel: Partial<CollectionCard> = {}): CollectionCard {
  compteur++;
  const addedAt = partiel.addedAt ?? ilYa(60);
  return {
    id: `doc-${compteur}`,
    tcgdexId: `sv01-${compteur}`,
    setId: 'sv01',
    localId: String(compteur),
    name: `Carte ${String(compteur).padStart(3, '0')}`,
    imageUrl: '',
    variant: 'normal',
    quantity: 1,
    addedAt,
    estimatedPrice: eur === null ? null : { eur, source: 'cardmarket', fetchedAt: addedAt },
    priceHistory: eur === null ? [] : [{ eur, date: addedAt }],
    details: { category: 'Pokémon', rarity: 'Commune', types: ['Eau'] },
    ...partiel,
  };
}

const calculer = (cartes: CollectionCard[]) => calculerTresor(versEntreeTresor(cartes, MAINTENANT));

describe('calculerTresor : totaux', () => {
  it('collection vide : tout à zéro, pas de prix moyen, pas de courbe', () => {
    const t = calculer([]);
    expect(t.valeurEur).toBe(0);
    expect(t.lignes).toBe(0);
    expect(t.exemplaires).toBe(0);
    expect(t.cartes).toBe(0);
    expect(t.exemplairesSansPrix).toBe(0);
    expect(t.prixMoyenEur).toBeNull();
    expect(t.podium).toEqual([]);
    expect(t.top10).toEqual([]);
    expect(t.partTop10).toBe(0);
    expect(t.tranches.map((x) => x.exemplaires)).toEqual([0, 0, 0, 0]);
    expect(t.repartitions.rarete).toEqual({ barres: [], autres: null });
    expect(t.repartitions.mois).toEqual({ barres: [], autres: null });
    expect(t.variation30.variationEur).toBe(0);
    expect(t.variation7.hausses).toEqual([]);
    expect(t.courbe).toEqual([]);
  });

  it('valeur = prix affiché × quantité, au centime près', () => {
    const t = calculer([carte(0.1, { quantity: 3 }), carte(0.2), carte(10)]);
    expect(t.valeurEur).toBe(10.5);
    expect(t.exemplaires).toBe(5);
    expect(t.lignes).toBe(3);
    expect(t.prixMoyenEur).toBe(2.1);
  });

  it('le prix vérifié prime sur l’estimation', () => {
    const t = calculer([carte(2, { verifiedPrice: { eur: 7, verifiedAt: ilYa(1) } })]);
    expect(t.valeurEur).toBe(7);
  });

  it('compte les cartes différentes, versions et doublons regroupés', () => {
    const a = carte(1);
    const t = calculer([
      a,
      carte(2, { tcgdexId: a.tcgdexId, variant: 'reverse' }),
      carte(3, { tcgdexId: a.tcgdexId, variant: 'reverse', condition: 'played' }),
      carte(4),
    ]);
    expect(t.lignes).toBe(4);
    expect(t.cartes).toBe(2);
  });

  it('sans prix : compte dans les exemplaires, pas dans les statistiques de prix', () => {
    const t = calculer([
      carte(null, { variant: 'firstEdition', quantity: 2 }),
      carte(null),
      carte(4, { quantity: 2 }),
    ]);
    expect(t.exemplaires).toBe(5);
    expect(t.exemplairesSansPrix).toBe(3);
    expect(t.valeurEur).toBe(8);
    expect(t.prixMoyenEur).toBe(4);
    expect(t.tranches.map((x) => x.exemplaires)).toEqual([0, 2, 0, 0]);
    expect(t.top10.map((c) => c.prixEur)).toEqual([4]);
    expect(t.repartitions.rarete.barres).toEqual([
      { cle: 'Commune', valeurEur: 8, exemplaires: 2 },
    ]);
  });

  it('uniquement des cartes sans prix : valeur nulle, pas de prix moyen', () => {
    const t = calculer([carte(null), carte(null, { variant: 'firstEdition' })]);
    expect(t.valeurEur).toBe(0);
    expect(t.exemplairesSansPrix).toBe(2);
    expect(t.prixMoyenEur).toBeNull();
    expect(t.partTop10).toBe(0);
    expect(t.courbe.every((p) => p.valeurEur === 0)).toBe(true);
  });
});

describe('calculerTresor : les plus précieuses', () => {
  it('podium et top 10 par prix unitaire, part du top 10 en valeur (quantités comprises)', () => {
    const cartes = Array.from({ length: 12 }, (_, i) => carte(i + 1));
    cartes[0].quantity = 10; // 1 € × 10, hors du top 10
    cartes[11].quantity = 2; // 12 € × 2
    const t = calculer(cartes);
    expect(t.podium.map((c) => c.prixEur)).toEqual([12, 11, 10]);
    expect(t.podium[0].valeurEur).toBe(24);
    expect(t.podium[0].quantite).toBe(2);
    expect(t.top10.map((c) => c.prixEur)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
    const valeurTop = 24 + (11 + 10 + 9 + 8 + 7 + 6 + 5 + 4 + 3);
    expect(t.valeurEur).toBe(valeurTop + 2 + 10);
    expect(t.partTop10).toBeCloseTo(valeurTop / t.valeurEur, 10);
  });

  it('moins de 10 cartes : top 10 réduit et part du top 10 de 100 %', () => {
    const t = calculer([carte(1), carte(2)]);
    expect(t.top10).toHaveLength(2);
    expect(t.podium).toHaveLength(2);
    expect(t.partTop10).toBe(1);
  });

  it("égalités : départage par nom puis par id, quel que soit l'ordre des lignes", () => {
    const cartes = [
      carte(5, { name: 'Salamèche', id: 'b' }),
      carte(5, { name: 'Bulbizarre', id: 'z' }),
      carte(5, { name: 'Salamèche', id: 'a' }),
      carte(5, { name: 'Évoli', id: 'c' }),
    ];
    const attendu = ['z', 'c', 'a'];
    expect(calculer(cartes).podium.map((c) => c.id)).toEqual(attendu);
    expect(calculer([...cartes].reverse()).podium.map((c) => c.id)).toEqual(attendu);
  });

  it('donne de quoi afficher la carte et ouvrir sa fiche', () => {
    const c = carte(3, { name: 'Mew', imageUrl: 'https://x/mew', variant: 'holo', localId: '151' });
    expect(calculer([c]).podium[0]).toEqual({
      id: c.id,
      tcgdexId: c.tcgdexId,
      nom: 'Mew',
      setId: 'sv01',
      localId: '151',
      imageUrl: 'https://x/mew',
      variant: 'holo',
      quantite: 1,
      approximatif: false,
      prixEur: 3,
      valeurEur: 3,
    });
  });
});

describe('calculerTresor : tranches de prix', () => {
  it('compte les exemplaires par tranche, bornes basses comprises', () => {
    const t = calculer([
      carte(0, { quantity: 2 }),
      carte(0.99),
      carte(1),
      carte(4.99, { quantity: 3 }),
      carte(5),
      carte(19.99),
      carte(20),
      carte(150, { quantity: 4 }),
    ]);
    expect(t.tranches).toEqual([
      { deEur: 0, aEur: 1, exemplaires: 3 },
      { deEur: 1, aEur: 5, exemplaires: 4 },
      { deEur: 5, aEur: 20, exemplaires: 2 },
      { deEur: 20, aEur: null, exemplaires: 5 },
    ]);
  });
});

describe('calculerTresor : répartitions', () => {
  it('par rareté, type (premier type, sinon catégorie) et série, de la plus forte valeur', () => {
    const t = calculer([
      carte(10, {
        setId: 'sv02',
        details: { category: 'Pokémon', rarity: 'Rare', types: ['Feu', 'Eau'] },
      }),
      carte(3, {
        details: { category: 'Dresseur', rarity: 'Peu commune', types: [] },
        quantity: 2,
      }),
      carte(1, { details: undefined }),
    ]);
    expect(t.repartitions.rarete.barres).toEqual([
      { cle: 'Rare', valeurEur: 10, exemplaires: 1 },
      { cle: 'Peu commune', valeurEur: 6, exemplaires: 2 },
      { cle: null, valeurEur: 1, exemplaires: 1 },
    ]);
    expect(t.repartitions.type.barres.map((b) => b.cle)).toEqual(['Feu', 'Dresseur', null]);
    expect(t.repartitions.serie.barres).toEqual([
      { cle: 'sv02', valeurEur: 10, exemplaires: 1 },
      { cle: 'sv01', valeurEur: 7, exemplaires: 3 },
    ]);
    expect(t.repartitions.serie.autres).toBeNull();
  });

  it('8 catégories tiennent en 8 barres, sans « Autres »', () => {
    const t = calculer(Array.from({ length: 8 }, (_, i) => carte(i + 1, { setId: `s${i}` })));
    expect(t.repartitions.serie.barres).toHaveLength(8);
    expect(t.repartitions.serie.autres).toBeNull();
  });

  it('au-delà de 8 catégories : 7 barres et le reste dans « Autres »', () => {
    const t = calculer(
      Array.from({ length: 11 }, (_, i) =>
        carte(i + 1, { setId: `s${String(i).padStart(2, '0')}` }),
      ),
    );
    const { barres, autres } = t.repartitions.serie;
    expect(barres.map((b) => b.valeurEur)).toEqual([11, 10, 9, 8, 7, 6, 5]);
    expect(autres).toEqual({ valeurEur: 1 + 2 + 3 + 4, exemplaires: 4, categories: 4 });
  });

  it('égalité de valeur : ordre alphabétique, non renseigné en dernier', () => {
    const t = calculer([
      carte(2, { details: undefined }),
      carte(2, { details: { category: 'Pokémon', rarity: 'Rare', types: [] } }),
      carte(2, { details: { category: 'Pokémon', rarity: 'Commune', types: [] } }),
    ]);
    expect(t.repartitions.rarete.barres.map((b) => b.cle)).toEqual(['Commune', 'Rare', null]);
  });

  it("par mois d'ajout : les 7 plus récents dans l'ordre, les plus anciens dans « Autres »", () => {
    const cartes = Array.from({ length: 10 }, (_, i) =>
      carte(1, { addedAt: new Date(2026, i, 15) }),
    );
    cartes.push(carte(5, { addedAt: new Date(2026, 9, 2) }));
    const { barres, autres } = calculer(cartes).repartitions.mois;
    expect(barres.map((b) => b.cle)).toEqual([
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
    ]);
    expect(barres[6]).toEqual({ cle: '2026-10', valeurEur: 6, exemplaires: 2 });
    expect(autres).toEqual({ valeurEur: 3, exemplaires: 3, categories: 3 });
  });

  it("cleMois suit le calendrier de l'appareil", () => {
    expect(cleMois(new Date(2026, 0, 1, 0, 30).getTime())).toBe('2026-01');
    expect(cleMois(new Date(2025, 11, 31, 23, 30).getTime())).toBe('2025-12');
  });

  it('cleMoisRapide donne la même clé que cleMois, bornes de mois et dates lointaines comprises', () => {
    const rapide = cleMoisRapide(MAINTENANT.getTime());
    const dates = [
      new Date(2026, 0, 1),
      new Date(2025, 11, 31, 23, 59, 59, 999),
      new Date(2026, 2, 29, 2, 30),
      new Date(2026, 9, 25, 2, 30),
      new Date(2016, 0, 1),
      new Date(2015, 11, 31, 23, 59),
      new Date(1999, 5, 15),
      new Date(2028, 0, 1),
    ].map((d) => d.getTime());
    const pas = 3.7 * 60 * 60 * 1000;
    for (let ms = new Date(2024, 0, 1).getTime(); ms < MAINTENANT.getTime(); ms += pas) {
      dates.push(ms);
    }
    for (const ms of dates) expect(rapide(ms)).toBe(cleMois(ms));
  });
});

describe('calculerTresor : variations', () => {
  it('30 jours : prix actuel − prix reconstruit au départ, ajouts compris', () => {
    const hausse = carte(12, {
      quantity: 2,
      priceHistory: [
        { eur: 10, date: ilYa(60) },
        { eur: 12, date: ilYa(5) },
      ],
    });
    const ajout = carte(3, { addedAt: ilYa(10) });
    const t = calculer([hausse, ajout]);
    expect(t.variation30.depuis).toBe(ilYa(30).getTime());
    expect(t.variation30.valeurDepartEur).toBe(20);
    expect(t.variation30.dontAjoutsEur).toBe(3);
    expect(t.variation30.variationEur).toBe(24 + 3 - 20);
    expect(
      t.variation30.hausses.map((m) => [m.id, m.prixDepartEur, m.prixEur, m.ecartEur]),
    ).toEqual([[hausse.id, 10, 12, 2]]);
    // L'ajout n'existait pas au départ : ni hausse ni baisse pour lui.
    expect(t.variation30.baisses).toEqual([]);
  });

  it('7 jours : 3 plus fortes hausses et baisses du prix unitaire, sans les prix inchangés', () => {
    const evolution = (de: number, a: number) =>
      carte(a, {
        priceHistory: [
          { eur: de, date: ilYa(60) },
          { eur: a, date: ilYa(2) },
        ],
      });
    const cartes = [
      evolution(1, 2),
      evolution(1, 5),
      evolution(1, 3),
      evolution(1, 9),
      evolution(10, 4),
      evolution(10, 9),
      evolution(10, 1),
      evolution(10, 8),
      carte(7),
    ];
    const { hausses, baisses } = calculer(cartes).variation7;
    expect(hausses.map((m) => m.ecartEur)).toEqual([8, 4, 2]);
    expect(baisses.map((m) => m.ecartEur)).toEqual([-9, -6, -2]);
  });

  it('égalités dans les hausses : départage par nom', () => {
    const evolution = (name: string) =>
      carte(2, {
        name,
        priceHistory: [
          { eur: 1, date: ilYa(60) },
          { eur: 2, date: ilYa(1) },
        ],
      });
    const t = calculer([
      evolution('Zorua'),
      evolution('Abra'),
      evolution('Mew'),
      evolution('Lokhlass'),
    ]);
    expect(t.variation7.hausses.map((m) => m.nom)).toEqual(['Abra', 'Lokhlass', 'Mew']);
  });

  it('un prix vérifié posé pendant la période compte comme une variation', () => {
    const c = carte(4, { verifiedPrice: { eur: 9, verifiedAt: ilYa(3) } });
    const t = calculer([c]);
    expect(t.variation7.hausses.map((m) => m.ecartEur)).toEqual([5]);
    expect(t.variation30.variationEur).toBe(5);
  });

  it('historique vide ou d’un seul point : pas de variation de prix', () => {
    const vide = carte(4, { priceHistory: [] });
    const unPoint = carte(6, { priceHistory: [{ eur: 6, date: ilYa(1) }] });
    const t = calculer([vide, unPoint]);
    expect(t.variation7.hausses).toEqual([]);
    expect(t.variation7.baisses).toEqual([]);
    expect(t.variation7.variationEur).toBe(0);
    expect(t.variation7.valeurDepartEur).toBe(10);
  });

  it('une carte qui perd son prix compte dans la variation totale, pas dans les baisses', () => {
    const c = carte(null, { priceHistory: [{ eur: 8, date: ilYa(60) }] });
    const t = calculer([c]);
    expect(t.variation7.valeurDepartEur).toBe(8);
    expect(t.variation7.variationEur).toBe(-8);
    expect(t.variation7.baisses).toEqual([]);
  });
});

describe('calculerTresor : courbe', () => {
  it('un point par semaine, dernier point maintenant et égal à la valeur totale', () => {
    const t = calculer([carte(3, { addedAt: ilYa(400) }), carte(2, { addedAt: ilYa(2) })]);
    expect(t.courbe).toHaveLength(52);
    expect(t.courbe[51]).toEqual({ date: MAINTENANT.getTime(), valeurEur: 5 });
    expect(t.courbe[50].date).toBe(MAINTENANT.getTime() - SEMAINE_MS);
    expect(t.courbe[0].valeurEur).toBe(3);
  });

  it('ne commence pas avant la première carte ajoutée', () => {
    const t = calculer([carte(3, { addedAt: ilYa(15) })]);
    expect(t.courbe.map((p) => (MAINTENANT.getTime() - p.date) / JOUR_MS)).toEqual([14, 7, 0]);
    expect(t.courbe.map((p) => p.valeurEur)).toEqual([3, 3, 3]);
  });

  it("carte ajoutée aujourd'hui : un seul point", () => {
    const t = calculer([carte(3, { addedAt: MAINTENANT })]);
    expect(t.courbe).toEqual([{ date: MAINTENANT.getTime(), valeurEur: 3 }]);
  });

  it("suit l'historique, avec la quantité actuelle", () => {
    const c = carte(4, {
      addedAt: ilYa(30),
      quantity: 2,
      priceHistory: [
        { eur: 1, date: ilYa(30) },
        { eur: 2, date: ilYa(14) },
        { eur: 3, date: ilYa(10) },
        { eur: 4, date: ilYa(1) },
      ],
    });
    // Points à J-28, J-21, J-14 (le point du jour compte), J-7, J.
    expect(calculer([c]).courbe.map((p) => p.valeurEur)).toEqual([2, 2, 4, 6, 8]);
  });

  it("l'historique recopié d'une autre ligne ne compte qu'à partir de l'ajout", () => {
    const c = carte(5, {
      addedAt: ilYa(10),
      priceHistory: [
        { eur: 1, date: ilYa(100) },
        { eur: 5, date: ilYa(50) },
      ],
    });
    expect(calculer([c]).courbe.map((p) => p.valeurEur)).toEqual([5, 5]);
  });
});
