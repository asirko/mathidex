import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import {
  connecteGuard,
  deconnecteGuard,
  parametresConnexion,
  urlDeRetour,
} from './auth.guards';
import { AuthService } from './auth.service';

describe('urlDeRetour', () => {
  it('garde un chemin interne, avec ses paramètres', () => {
    expect(urlDeRetour('/series')).toBe('/series');
    expect(urlDeRetour('/series?bloc=ev#haut')).toBe('/series?bloc=ev#haut');
  });

  it("renvoie l'accueil sans retour, ou pour un retour externe", () => {
    expect(urlDeRetour(null)).toBe('/collection');
    expect(urlDeRetour(undefined)).toBe('/collection');
    expect(urlDeRetour('')).toBe('/collection');
    expect(urlDeRetour('https://exemple.com')).toBe('/collection');
    expect(urlDeRetour('//exemple.com')).toBe('/collection');
    expect(urlDeRetour('/\\exemple.com')).toBe('/collection');
  });

  it('ne renvoie jamais vers la page de connexion', () => {
    expect(urlDeRetour('/connexion')).toBe('/collection');
    expect(urlDeRetour('/connexion?retour=/series')).toBe('/collection');
  });
});

describe('parametresConnexion', () => {
  it("garde la page demandée, sauf l'accueil", () => {
    expect(parametresConnexion('/series')).toEqual({ retour: '/series' });
    expect(parametresConnexion('/collection')).toEqual({});
    expect(parametresConnexion('/')).toEqual({});
  });
});

@Component({ template: 'page' })
class Page {}

describe('gardes de connexion', () => {
  let connecte: ReturnType<typeof signal<boolean>>;
  let signalerPret: () => void;

  function configurer(pret: boolean): void {
    connecte = signal(false);
    const promesse = new Promise<void>((resoudre) => (signalerPret = resoudre));
    if (pret) signalerPret();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { connecte, attendrePret: () => promesse } },
        provideRouter([
          { path: 'connexion', component: Page, canActivate: [deconnecteGuard] },
          {
            path: '',
            canActivate: [connecteGuard],
            children: [
              { path: 'collection', component: Page },
              { path: 'series', component: Page },
              { path: '', pathMatch: 'full', redirectTo: 'collection' },
            ],
          },
        ]),
      ],
    });
  }

  const url = () => TestBed.inject(Router).url;

  beforeEach(() => TestBed.resetTestingModule());

  it('renvoie un visiteur non connecté vers /connexion, en gardant la page demandée', async () => {
    configurer(true);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/series?bloc=ev');
    expect(url()).toBe('/connexion?retour=%2Fseries%3Fbloc%3Dev');
  });

  it("n'ajoute pas de retour quand la page demandée est l'accueil", async () => {
    configurer(true);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/');
    expect(url()).toBe('/connexion');
  });

  it('laisse passer un utilisateur connecté', async () => {
    configurer(true);
    connecte.set(true);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/series');
    expect(url()).toBe('/series');
  });

  it("attend l'état initial de Firebase avant de décider (pas de flash)", async () => {
    configurer(false);
    const harness = await RouterTestingHarness.create();
    const navigation = harness.navigateByUrl('/series');
    await new Promise((r) => setTimeout(r));
    // Toujours en attente : ni la page, ni la connexion.
    expect(url()).toBe('/');

    connecte.set(true); // session restaurée
    signalerPret();
    await navigation;
    expect(url()).toBe('/series');
  });

  it('laisse un visiteur non connecté sur /connexion', async () => {
    configurer(true);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/connexion?retour=/series');
    expect(url()).toBe('/connexion?retour=%2Fseries');
  });

  it("renvoie un utilisateur connecté de /connexion vers l'URL de retour", async () => {
    configurer(true);
    connecte.set(true);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/connexion?retour=%2Fseries');
    expect(url()).toBe('/series');
  });

  it("renvoie un utilisateur connecté de /connexion vers l'accueil sans retour valable", async () => {
    configurer(true);
    connecte.set(true);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/connexion?retour=https://exemple.com');
    expect(url()).toBe('/collection');
  });
});
