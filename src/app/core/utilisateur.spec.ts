import { initiale, nomUtilisateur } from './utilisateur';

describe('nomUtilisateur', () => {
  it('nom Google en priorité', () => {
    expect(nomUtilisateur({ displayName: ' Zoé Martin ', email: 'zoe@example.com' })).toBe(
      'Zoé Martin',
    );
  });

  it("à défaut, l'e-mail", () => {
    expect(nomUtilisateur({ displayName: '  ', email: 'zoe@example.com' })).toBe(
      'zoe@example.com',
    );
    expect(nomUtilisateur({ displayName: null, email: 'zoe@example.com' })).toBe(
      'zoe@example.com',
    );
  });

  it('sinon « Mon compte »', () => {
    expect(nomUtilisateur({ displayName: null, email: null })).toBe('Mon compte');
    expect(nomUtilisateur(null)).toBe('Mon compte');
  });
});

describe('initiale', () => {
  it('première lettre en majuscule, accents et emoji compris', () => {
    expect(initiale('zoé')).toBe('Z');
    expect(initiale('éloïse')).toBe('É');
    expect(initiale('😀 Léo')).toBe('😀');
    expect(initiale('')).toBe('?');
  });
});
