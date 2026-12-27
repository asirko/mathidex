import { CollectionCard } from '../cartes/collection-card.models';
import { POKEDEX, numerosDuNom, parPokemon } from './pokedex';

describe('POKEDEX', () => {
  it("liste les Pokémon dans l'ordre national", () => {
    expect(POKEDEX.length).toBeGreaterThanOrEqual(1025);
    expect(POKEDEX[0]).toEqual({ numero: 1, nom: 'Bulbizarre' });
    expect(POKEDEX[24]).toEqual({ numero: 25, nom: 'Pikachu' });
    expect(POKEDEX[1024]).toEqual({ numero: 1025, nom: 'Pêchaminus' });
  });

  it('retrouve chaque Pokémon par son propre nom', () => {
    expect(POKEDEX.filter((p) => numerosDuNom(p.nom).join() !== String(p.numero))).toEqual([]);
  });
});

describe('numerosDuNom', () => {
  it.each<[string, number[]]>([
    ['Dracaufeu-ex', [6]],
    ['Méga-Rayquaza\u2011ex', [384]],
    ["Psykokwak d'Ondine", [54]],
    ["Raichu d'Alola", [26]],
    ['Pikachu et Zekrom-GX', [25, 644]],
    ['Mewtwo', [150]],
    ['Porygon-Z', [474]],
    ['Porygon2', [233]],
    ['Porygon', [137]],
    ['Nidoran♀', [29]],
    ['Nidoran♂', [32]],
    ['M. Mime de Galar', [122]],
    ['Type:0', [772]],
    ['Recherches Professorales', []],
    ['', []],
  ])('%s', (nom, attendu) => expect(numerosDuNom(nom)).toEqual(attendu));

  // Numéros donnés par TCGdex pour ces cartes.
  it.each<[string, number]>([
    ['Carchacrock-ex de Cynthia', 445],
    ['Crocodil', 159],
    ['Deuxmiaou', 150],
    ['Élector ex', 145],
    ['Fleurisson', 156],
    ['Flygon Niv. 65', 330],
    ['Forretress G Niv. 35', 205],
    ['Gradhyena ex', 262],
    ['Maraistre', 195],
    ['Marcracrin', 220],
    ['Mime Junior', 439],
    ['Nœufnœuf', 102],
    ['Noeufnoeuf', 102],
    ['Nostenfert G', 169],
    ['Polychombr', 353],
    ['Pomdepic', 204],
    ['PrimoGroudon EX', 383],
    ['PrimoKyogre EX', 382],
    ['Raflésia', 45],
    ['Sachanobi EX', 658],
    ['Statoss', 121],
    ['Taupikeur', 50],
  ])('autre graphie : %s', (nom, numero) => expect(numerosDuNom(nom)).toEqual([numero]));
});

describe('parPokemon', () => {
  const carte = (name: string, category?: string) =>
    ({
      name,
      ...(category ? { details: { category, rarity: null, types: [] } } : {}),
    }) as CollectionCard;

  it('range une carte à deux Pokémon sous chacun', () => {
    const duo = carte('Pikachu et Zekrom-GX', 'Pokémon');
    const seul = carte('Pikachu');
    const range = parPokemon([duo, seul]);
    expect(range.get(25)).toEqual([duo, seul]);
    expect(range.get(644)).toEqual([duo]);
  });

  it('ignore un Dresseur qui cite un Pokémon', () => {
    expect(parPokemon([carte('Lien Spirituel Dracaufeu', 'Dresseur')]).size).toBe(0);
  });
});
