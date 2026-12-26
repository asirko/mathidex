import { LigneTresor } from './entree-tresor';
import { dernierIndiceAuPlus, prixALaDate } from './prix-a-une-date';

const MAINTENANT = 10_000;

function ligne(partiel: Partial<LigneTresor> = {}): LigneTresor {
  return {
    id: 'l',
    tcgdexId: 't',
    nom: 'Pikachu',
    setId: 's',
    localId: '1',
    imageUrl: '',
    variant: 'normal',
    quantite: 1,
    ajouteeLe: 0,
    prix: 400,
    estimation: 400,
    prixVerifie: null,
    verifieLe: null,
    datesHistorique: [1000, 2000, 3000],
    prixHistorique: [100, 200, 300],
    rarete: null,
    type: null,
    ...partiel,
  };
}

describe('dernierIndiceAuPlus', () => {
  it('trouve le dernier élément ≤ t par dichotomie', () => {
    const dates = [10, 20, 20, 30];
    expect(dernierIndiceAuPlus(dates, 5)).toBe(-1);
    expect(dernierIndiceAuPlus(dates, 10)).toBe(0);
    expect(dernierIndiceAuPlus(dates, 25)).toBe(2);
    expect(dernierIndiceAuPlus(dates, 30)).toBe(3);
    expect(dernierIndiceAuPlus(dates, 99)).toBe(3);
    expect(dernierIndiceAuPlus([], 99)).toBe(-1);
  });
});

describe('prixALaDate', () => {
  it("prend le dernier point de l'historique à cette date, point du jour compris", () => {
    const l = ligne();
    expect(prixALaDate(l, 1999, MAINTENANT)).toBe(100);
    expect(prixALaDate(l, 2000, MAINTENANT)).toBe(200);
    expect(prixALaDate(l, 9999, MAINTENANT)).toBe(300);
  });

  it("prend le premier point avant le début de l'historique", () => {
    expect(prixALaDate(ligne(), 0, MAINTENANT)).toBe(100);
  });

  it('à partir de maintenant, prend le prix affiché aujourd’hui', () => {
    expect(prixALaDate(ligne(), MAINTENANT, MAINTENANT)).toBe(400);
    // Cardmarket n'a plus de prix : l'historique garde l'ancien, l'écran n'affiche rien.
    expect(prixALaDate(ligne({ prix: null, estimation: null }), MAINTENANT, MAINTENANT)).toBeNull();
    expect(prixALaDate(ligne({ prix: null, estimation: null }), 5000, MAINTENANT)).toBe(300);
  });

  it("sans historique, prend l'estimation ; sans estimation non plus, pas de prix", () => {
    const vide = ligne({ datesHistorique: [], prixHistorique: [] });
    expect(prixALaDate(vide, 500, MAINTENANT)).toBe(400);
    expect(prixALaDate({ ...vide, prix: null, estimation: null }, 500, MAINTENANT)).toBeNull();
  });

  it('avec un seul point, ce point vaut pour toute la période passée', () => {
    const un = ligne({ datesHistorique: [5000], prixHistorique: [250] });
    expect(prixALaDate(un, 0, MAINTENANT)).toBe(250);
    expect(prixALaDate(un, 6000, MAINTENANT)).toBe(250);
  });

  it('le prix vérifié compte à partir de sa date seulement', () => {
    const l = ligne({ prix: 900, prixVerifie: 900, verifieLe: 2500 });
    expect(prixALaDate(l, 2499, MAINTENANT)).toBe(200);
    expect(prixALaDate(l, 2500, MAINTENANT)).toBe(900);
    expect(prixALaDate(l, 9000, MAINTENANT)).toBe(900);
  });

  it('prix vérifié sans historique ni estimation (Édition 1) : pas de prix avant sa date', () => {
    const l = ligne({
      prix: 5000,
      estimation: null,
      prixVerifie: 5000,
      verifieLe: 4000,
      datesHistorique: [],
      prixHistorique: [],
    });
    expect(prixALaDate(l, 3999, MAINTENANT)).toBeNull();
    expect(prixALaDate(l, 4000, MAINTENANT)).toBe(5000);
  });
});
