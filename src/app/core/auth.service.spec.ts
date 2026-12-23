import { TestBed } from '@angular/core/testing';
import type { User } from '@angular/fire/auth';

import { CollectionsService } from '../data/collections/collections.service';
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
  const intrus = { uid: 'uid-intrus', email: 'intrus@example.com' } as User;
  const REFUS = { code: 'permission-denied' };
  const HORS_LIGNE = { code: 'unavailable' };

  let notifier: (u: User | null) => void;
  let desabonne: ReturnType<typeof vi.fn>;
  let api: { [K in keyof AuthFirebase]: ReturnType<typeof vi.fn> };
  let mesCollections: ReturnType<typeof vi.fn>;

  function creer(): AuthService {
    TestBed.configureTestingModule({
      providers: [
        { provide: AUTH_FIREBASE, useValue: api },
        { provide: CollectionsService, useValue: { mesCollections } },
      ],
    });
    return TestBed.inject(AuthService);
  }

  /** Laisse les promesses en attente se résoudre. */
  const attendre = () => new Promise((r) => setTimeout(r));

  beforeEach(() => {
    TestBed.resetTestingModule();
    desabonne = vi.fn();
    api = {
      surChangement: vi.fn((cb: (u: User | null) => void) => {
        notifier = cb;
        return desabonne;
      }),
      // Comme Firebase : la popup notifie le nouvel utilisateur avant de se résoudre.
      connexionGoogle: vi.fn(async () => {
        notifier(mathis);
        return mathis;
      }),
      deconnexion: vi.fn(async () => notifier(null)),
    };
    mesCollections = vi.fn(async () => []);
  });

  it("n'est pas prêt tant que Firebase n'a pas donné l'état initial", () => {
    const auth = creer();
    expect(auth.pret()).toBe(false);
    expect(auth.utilisateur()).toBeNull();
    expect(auth.connecte()).toBe(false);
  });

  it('est prêt tout de suite sans session', () => {
    const auth = creer();
    notifier(null);
    expect(auth.pret()).toBe(true);
    expect(auth.connecte()).toBe(false);
    expect(auth.acces()).toBe('aucun');
    expect(mesCollections).not.toHaveBeenCalled();
  });

  describe('session restaurée', () => {
    it("n'est prête et connectée qu'après le contrôle d'accès", async () => {
      let accepter!: () => void;
      mesCollections.mockReturnValue(new Promise<void>((r) => (accepter = r)));
      const auth = creer();
      let resolue = false;
      void auth.attendrePret().then(() => (resolue = true));

      notifier(mathis);
      await attendre();
      expect(mesCollections).toHaveBeenCalledWith('uid-mathis');
      expect(auth.acces()).toBe('verification');
      expect(auth.pret()).toBe(false);
      expect(auth.connecte()).toBe(false);
      expect(resolue).toBe(false);

      accepter();
      await attendre();
      expect(auth.acces()).toBe('autorise');
      expect(auth.pret()).toBe(true);
      expect(auth.connecte()).toBe(true);
      expect(resolue).toBe(true);
    });

    it('déconnecte un compte refusé et garde son e-mail', async () => {
      mesCollections.mockRejectedValue(REFUS);
      const auth = creer();
      notifier(intrus);
      await auth.attendrePret();
      await attendre();
      expect(api.deconnexion).toHaveBeenCalledOnce();
      expect(auth.connecte()).toBe(false);
      expect(auth.utilisateur()).toBeNull();
      expect(auth.refus()).toEqual({ email: 'intrus@example.com' });
    });

    it('laisse entrer hors ligne, sans déconnecter', async () => {
      mesCollections.mockRejectedValue(HORS_LIGNE);
      const auth = creer();
      notifier(mathis);
      await auth.attendrePret();
      expect(auth.connecte()).toBe(true);
      expect(api.deconnexion).not.toHaveBeenCalled();
    });

    it("ignore le contrôle d'un utilisateur qui a changé entre-temps", async () => {
      let refuser!: (e: unknown) => void;
      mesCollections.mockReturnValueOnce(new Promise((_, r) => (refuser = r)));
      const auth = creer();
      notifier(intrus);
      notifier(null);
      refuser(REFUS);
      await attendre();
      expect(api.deconnexion).not.toHaveBeenCalled();
      expect(auth.refus()).toBeNull();
    });
  });

  describe('seConnecter', () => {
    it("ouvre la connexion Google, contrôle l'accès et renvoie vrai", async () => {
      const auth = creer();
      notifier(null);
      await expect(auth.seConnecter()).resolves.toBe(true);
      expect(api.connexionGoogle).toHaveBeenCalledOnce();
      expect(mesCollections).toHaveBeenCalledOnce();
      expect(auth.connecte()).toBe(true);
    });

    it('fonctionne aussi quand Firebase notifie après la fin de la popup', async () => {
      api.connexionGoogle.mockImplementation(async () => {
        setTimeout(() => notifier(mathis));
        return mathis;
      });
      const auth = creer();
      notifier(null);
      await expect(auth.seConnecter()).resolves.toBe(true);
      await attendre();
      expect(mesCollections).toHaveBeenCalledOnce();
      expect(auth.connecte()).toBe(true);
    });

    it("renvoie faux sans erreur si l'enfant ferme la popup", async () => {
      api.connexionGoogle.mockRejectedValue({ code: 'auth/popup-closed-by-user' });
      const auth = creer();
      notifier(null);
      await expect(auth.seConnecter()).resolves.toBe(false);
      expect(mesCollections).not.toHaveBeenCalled();
    });

    it('propage les vraies erreurs de la popup', async () => {
      const erreur = { code: 'auth/network-request-failed' };
      api.connexionGoogle.mockRejectedValue(erreur);
      await expect(creer().seConnecter()).rejects.toBe(erreur);
    });

    it('refuse un compte hors liste blanche : déconnexion, e-mail gardé, renvoie faux', async () => {
      api.connexionGoogle.mockImplementation(async () => {
        notifier(intrus);
        return intrus;
      });
      mesCollections.mockRejectedValue(REFUS);
      const auth = creer();
      notifier(null);

      await expect(auth.seConnecter()).resolves.toBe(false);
      expect(api.deconnexion).toHaveBeenCalledOnce();
      expect(auth.connecte()).toBe(false);
      expect(auth.refus()).toEqual({ email: 'intrus@example.com' });
    });

    it('efface le refus précédent à la tentative suivante', async () => {
      mesCollections.mockRejectedValueOnce(REFUS);
      const auth = creer();
      notifier(null);
      await auth.seConnecter();
      expect(auth.refus()).not.toBeNull();

      await expect(auth.seConnecter()).resolves.toBe(true);
      expect(auth.refus()).toBeNull();
    });

    it("hors ligne : lève l'erreur sans déconnecter, puis relance seulement le contrôle", async () => {
      mesCollections.mockRejectedValueOnce(HORS_LIGNE);
      const auth = creer();
      notifier(null);

      await expect(auth.seConnecter()).rejects.toBe(HORS_LIGNE);
      expect(api.deconnexion).not.toHaveBeenCalled();
      expect(auth.utilisateur()).toBe(mathis);
      expect(auth.acces()).toBe('echec');
      expect(auth.connecte()).toBe(false);

      await expect(auth.seConnecter()).resolves.toBe(true);
      expect(api.connexionGoogle).toHaveBeenCalledOnce();
      expect(mesCollections).toHaveBeenCalledTimes(2);
      expect(auth.connecte()).toBe(true);
    });
  });

  describe('page d’invitation (session hors liste blanche gardée)', () => {
    beforeEach(() => {
      api.connexionGoogle.mockImplementation(async () => {
        notifier(intrus);
        return intrus;
      });
    });

    it('garde connecté un compte refusé, sans refus affiché', async () => {
      mesCollections.mockRejectedValue(REFUS);
      const auth = creer();
      auth.garderSessionHorsListe(true);
      notifier(null);

      await expect(auth.seConnecter()).resolves.toBe(false);
      expect(api.deconnexion).not.toHaveBeenCalled();
      expect(auth.utilisateur()).toBe(intrus);
      expect(auth.acces()).toBe('refuse');
      expect(auth.connecte()).toBe(false);
      expect(auth.refus()).toBeNull();
    });

    it('garde aussi une session restaurée refusée', async () => {
      mesCollections.mockRejectedValue(REFUS);
      const auth = creer();
      auth.garderSessionHorsListe(true);
      notifier(intrus);
      await auth.attendrePret();
      await attendre();
      expect(api.deconnexion).not.toHaveBeenCalled();
      expect(auth.utilisateur()).toBe(intrus);
    });

    it('déconnecte le compte toujours refusé quand on quitte la page', async () => {
      mesCollections.mockRejectedValue(REFUS);
      const auth = creer();
      auth.garderSessionHorsListe(true);
      notifier(null);
      await auth.seConnecter();

      auth.garderSessionHorsListe(false);
      await attendre();
      expect(api.deconnexion).toHaveBeenCalledOnce();
      expect(auth.utilisateur()).toBeNull();
    });

    it('reverifier : autorisé après acceptation, la sortie ne déconnecte plus', async () => {
      mesCollections.mockRejectedValueOnce(REFUS);
      const auth = creer();
      auth.garderSessionHorsListe(true);
      notifier(null);
      await auth.seConnecter();

      await expect(auth.reverifier()).resolves.toBe(true);
      expect(auth.connecte()).toBe(true);
      auth.garderSessionHorsListe(false);
      await attendre();
      expect(api.deconnexion).not.toHaveBeenCalled();
    });

    it("reverifier lève l'erreur si le contrôle n'aboutit pas, et renvoie faux sans session", async () => {
      const auth = creer();
      notifier(null);
      await expect(auth.reverifier()).resolves.toBe(false);

      mesCollections.mockRejectedValueOnce(REFUS).mockRejectedValueOnce(HORS_LIGNE);
      auth.garderSessionHorsListe(true);
      await auth.seConnecter();
      await expect(auth.reverifier()).rejects.toBe(HORS_LIGNE);
    });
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
