import { EnvironmentInjector, InjectionToken, createEnvironmentInjector, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { FirebaseService, abonnementDiffere } from './firebase.service';

const VALEUR = new InjectionToken<string>('VALEUR');

describe('FirebaseService', () => {
  function creer(): FirebaseService {
    const service = TestBed.inject(FirebaseService);
    // Pas de vrai Firebase : un injecteur enfant qui fournit VALEUR.
    vi.spyOn(service, 'injecteur').mockResolvedValue(
      createEnvironmentInjector(
        [{ provide: VALEUR, useValue: 'firebase' }],
        TestBed.inject(EnvironmentInjector),
      ),
    );
    return service;
  }

  it("exécute la fabrique une seule fois, dans l'injecteur Firebase", async () => {
    const fabrique = vi.fn(() => ({ valeur: inject(VALEUR) }));
    const api = creer().adaptateur(() => Promise.resolve(fabrique));

    expect(await api()).toEqual({ valeur: 'firebase' });
    expect(await api()).toBe(await api());
    expect(fabrique).toHaveBeenCalledTimes(1);
  });

  it('réessaie le chargement après un échec', async () => {
    const charger = vi
      .fn<() => Promise<() => string>>()
      .mockRejectedValueOnce(new Error('hors ligne'))
      .mockResolvedValue(() => 'ok');
    const api = creer().adaptateur(charger);

    await expect(api()).rejects.toThrow('hors ligne');
    expect(await api()).toBe('ok');
    expect(charger).toHaveBeenCalledTimes(2);
  });
});

describe('abonnementDiffere', () => {
  it("s'abonne une fois l'adaptateur chargé, et se désabonne", async () => {
    const desabonner = vi.fn();
    const abonner = vi.fn(() => desabonner);
    const arreter = abonnementDiffere(Promise.resolve('a'), abonner, vi.fn());

    await Promise.resolve();
    expect(abonner).toHaveBeenCalledWith('a');
    arreter();
    expect(desabonner).toHaveBeenCalledTimes(1);
  });

  it("ne s'abonne pas si l'on s'est désabonné avant le chargement", async () => {
    const abonner = vi.fn(() => vi.fn());
    const arreter = abonnementDiffere(Promise.resolve('a'), abonner, vi.fn());

    arreter();
    await Promise.resolve();
    expect(abonner).not.toHaveBeenCalled();
  });

  it("transmet l'erreur de chargement", async () => {
    const echec = vi.fn();
    abonnementDiffere(Promise.reject(new Error('hors ligne')), vi.fn(), echec);

    await new Promise((r) => setTimeout(r));
    expect(echec).toHaveBeenCalledWith(new Error('hors ligne'));
  });
});
