import { TopBorne } from './top-borne';

describe('TopBorne', () => {
  const decroissant = (a: number, b: number) => b - a;

  it('garde les N meilleurs, dans l’ordre', () => {
    const top = new TopBorne(3, decroissant);
    for (const n of [5, 1, 9, 3, 7, 2, 8]) top.ajouter(n);
    expect(top.liste()).toEqual([9, 8, 7]);
  });

  it('garde moins de N éléments s’il y en a moins', () => {
    const top = new TopBorne(10, decroissant);
    top.ajouter(2);
    top.ajouter(4);
    expect(top.liste()).toEqual([4, 2]);
    expect(new TopBorne(0, decroissant).entrerait(1)).toBe(false);
  });

  it("donne le même résultat quel que soit l'ordre des ajouts, avec un départage", () => {
    interface E {
      prix: number;
      nom: string;
    }
    const ordre = (a: E, b: E) => b.prix - a.prix || a.nom.localeCompare(b.nom);
    const elements: E[] = [
      { prix: 5, nom: 'c' },
      { prix: 5, nom: 'a' },
      { prix: 5, nom: 'b' },
      { prix: 1, nom: 'z' },
    ];
    const a = new TopBorne(2, ordre);
    const b = new TopBorne(2, ordre);
    elements.forEach((e) => a.ajouter(e));
    [...elements].reverse().forEach((e) => b.ajouter(e));
    expect(a.liste().map((e) => e.nom)).toEqual(['a', 'b']);
    expect(b.liste()).toEqual(a.liste());
  });

  it("n'expose pas son tableau interne", () => {
    const top = new TopBorne(2, decroissant);
    top.ajouter(1);
    top.liste().push(99);
    expect(top.liste()).toEqual([1]);
  });
});
