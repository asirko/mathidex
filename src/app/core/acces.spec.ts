import { classerErreurVerification, etatApresVerification } from './acces';

describe('classerErreurVerification', () => {
  it('reconnaît un refus des règles Firestore', () => {
    expect(classerErreurVerification({ code: 'permission-denied' })).toBe('refuse');
    expect(classerErreurVerification({ code: 'firestore/permission-denied' })).toBe('refuse');
    expect(classerErreurVerification({ code: 'unauthenticated' })).toBe('refuse');
  });

  it('reconnaît un serveur injoignable', () => {
    expect(classerErreurVerification({ code: 'unavailable' })).toBe('reseau');
    expect(classerErreurVerification({ code: 'deadline-exceeded' })).toBe('reseau');
  });

  it('range le reste dans « erreur »', () => {
    expect(classerErreurVerification({ code: 'internal' })).toBe('erreur');
    expect(classerErreurVerification(new Error('boum'))).toBe('erreur');
    expect(classerErreurVerification(null)).toBe('erreur');
  });
});

describe('etatApresVerification', () => {
  it('ouvre l’app si la lecture est acceptée', () => {
    expect(etatApresVerification('autorise', 'connexion')).toBe('autorise');
    expect(etatApresVerification('autorise', 'session')).toBe('autorise');
  });

  it('refuse toujours un compte hors liste blanche', () => {
    expect(etatApresVerification('refuse', 'connexion')).toBe('refuse');
    expect(etatApresVerification('refuse', 'session')).toBe('refuse');
  });

  it('juste après la connexion, un contrôle impossible reste sur la page de connexion', () => {
    expect(etatApresVerification('reseau', 'connexion')).toBe('echec');
    expect(etatApresVerification('erreur', 'connexion')).toBe('echec');
  });

  it('laisse entrer une session restaurée si le contrôle est impossible (hors ligne)', () => {
    expect(etatApresVerification('reseau', 'session')).toBe('autorise');
    expect(etatApresVerification('erreur', 'session')).toBe('autorise');
  });
});
