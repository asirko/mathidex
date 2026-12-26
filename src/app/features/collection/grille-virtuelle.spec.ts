import { MARGE_RANGEES, colonnesCalculees, fenetreVisible } from './grille-virtuelle';

describe('fenetreVisible', () => {
  const mesures = { colonnes: 4, hauteurRangee: 300, haut: 0, hauteurVue: 900 };

  it('dessine les rangées visibles et une marge en dessous, en haut de la grille', () => {
    expect(fenetreVisible(400, mesures)).toEqual({
      debut: 0,
      fin: 3 + MARGE_RANGEES,
      rangees: 100,
    });
  });

  it('suit le défilement, avec une marge au-dessus et au-dessous', () => {
    // 3 000 px plus bas : rangées 10 à 13 visibles.
    expect(fenetreVisible(400, { ...mesures, haut: 3000 })).toEqual({
      debut: 10 - MARGE_RANGEES,
      fin: 13 + MARGE_RANGEES,
      rangees: 100,
    });
  });

  it('ne dépasse pas la fin de la grille', () => {
    expect(fenetreVisible(10, { ...mesures, haut: 5000 })).toEqual({
      debut: 3,
      fin: 3,
      rangees: 3,
    });
    expect(fenetreVisible(10, mesures)).toEqual({ debut: 0, fin: 3, rangees: 3 });
  });

  it('dessine les premières rangées tant que la grille est plus bas que la zone visible', () => {
    expect(fenetreVisible(400, { ...mesures, haut: -400 })).toEqual({
      debut: 0,
      fin: 2 + MARGE_RANGEES,
      rangees: 100,
    });
  });

  it('dessine tout sans mise en page ou sans hauteur de rangée', () => {
    expect(fenetreVisible(400, { ...mesures, hauteurVue: 0 })).toEqual({
      debut: 0,
      fin: 100,
      rangees: 100,
    });
    expect(fenetreVisible(400, { ...mesures, hauteurRangee: 0 })).toMatchObject({ fin: 100 });
  });

  it('ne renvoie rien pour une grille vide', () => {
    expect(fenetreVisible(0, mesures)).toEqual({ debut: 0, fin: 0, rangees: 0 });
  });
});

describe('colonnesCalculees', () => {
  it('compte les pistes de la grille calculée', () => {
    expect(colonnesCalculees('120px 120px 120px')).toBe(3);
    expect(colonnesCalculees(' 98.5px 98.5px 98.5px 98.5px 98.5px 98.5px ')).toBe(6);
  });

  it('vaut 1 pour une grille sans pistes', () => {
    expect(colonnesCalculees('none')).toBe(1);
    expect(colonnesCalculees('')).toBe(1);
  });
});
