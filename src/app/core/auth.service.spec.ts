import { TestBed } from '@angular/core/testing';
import type { User } from '@angular/fire/auth';

import { AUTH_FIREBASE, AuthFirebase, AuthService, estAnnulationConnexion } from './auth.service';

describe('estAnnulationConnexion', () => {
  it('reconnaît une popup fermée ou remplacée par une autre', () => {
    expect(estAnnulationConnexion({ code: 'auth/popup-closed-by-user' })).toBe(true);
    expect(estAnnulationConnexion({ code: 'auth/cancelled-popup-request' })).toBe(true);
    expect(estAnnulationConnexion({ code: 'auth/user-cancelled' })).toBe(true);
  });

  it('laisse passer les vraies erreurs', () => {
    expect(estAnnulationConnexion({ code: 'auth/popup-blocked' })).toBe(false);
    expect(estAnnulationConnexion({ code: 'auth/network-request-failed' })).toBe(false);
    expect(estAnnulationConnexion(new Error('boum'))).toBe(false);
    expect(estAnnulationConnexion(null)).toBe(false);
  });
});

describe('AuthService', () => {
  const mathis = { uid: 'uid-mathis', email: 'mathis@example.com' } as User;
  let notifier: (u: User | null) => void;
  let desabonne: ReturnType<typeof vi.fn>;
  let api: { [K in keyof AuthFirebase]: ReturnType<typeof vi.fn> };

  function creer(): AuthService {
    TestBed.configureTestingModule({
      providers: [{ provide: AUTH_FIREBASE, useValue: api }],
    });
    return TestBed.inject(AuthService);
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    desabonne = vi.fn();
    api = {
      surChangement: vi.fn((cb: (u: User | null) => void) => {
        notifier = cb;
        return desabonne;
      }),
      connexionGoogle: vi.fn(async () => undefined),
      deconnexion: vi.fn(async () => undefined),
    };
  });

  it("n'est pas prêt tant que Firebase n'a pas donné l'état initial", () => {
    const auth = creer();
    expect(auth.pret()).toBe(false);
    expect(auth.utilisateur()).toBeNull();
    expect(auth.connecte()).toBe(false);
  });

  it("suit l'utilisateur connecté puis déconnecté", () => {
    const auth = creer();
    notifier(mathis);
    expect(auth.pret()).toBe(true);
    expect(auth.utilisateur()).toBe(mathis);
    expect(auth.connecte()).toBe(true);

    notifier(null);
    expect(auth.pret()).toBe(true);
    expect(auth.utilisateur()).toBeNull();
    expect(auth.connecte()).toBe(false);
  });

  it("attendrePret() ne se résout qu'après l'état initial de Firebase", async () => {
    const auth = creer();
    let resolue = false;
    const attente = auth.attendrePret().then(() => (resolue = true));
    await Promise.resolve();
    expect(resolue).toBe(false);

    notifier(null);
    await attente;
    expect(resolue).toBe(true);
  });

  it('seConnecter ouvre la connexion Google et renvoie vrai', async () => {
    const auth = creer();
    await expect(auth.seConnecter()).resolves.toBe(true);
    expect(api.connexionGoogle).toHaveBeenCalledOnce();
  });

  it("seConnecter renvoie faux sans erreur si l'enfant ferme la popup", async () => {
    api.connexionGoogle.mockRejectedValue({ code: 'auth/popup-closed-by-user' });
    await expect(creer().seConnecter()).resolves.toBe(false);
  });

  it('seConnecter propage les vraies erreurs', async () => {
    const erreur = { code: 'auth/network-request-failed' };
    api.connexionGoogle.mockRejectedValue(erreur);
    await expect(creer().seConnecter()).rejects.toBe(erreur);
  });

  it('seDeconnecter déconnecte de Firebase', async () => {
    await creer().seDeconnecter();
    expect(api.deconnexion).toHaveBeenCalledOnce();
  });

  it("se désabonne de Firebase quand l'injecteur est détruit", () => {
    creer();
    TestBed.resetTestingModule();
    expect(desabonne).toHaveBeenCalledOnce();
  });
});
