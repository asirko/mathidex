import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { adminEnProductionGuard, adminGuard } from './admin.guard';
import { AdminService } from './admin.service';
import { AuthService } from './auth.service';
import { MODE_DEVELOPPEMENT } from './mode-developpement';

@Component({ template: 'page' })
class Page {}

describe('adminGuard', () => {
  async function naviguer(estAdmin: boolean): Promise<string> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { attendrePret: async () => undefined } },
        { provide: AdminService, useValue: { verifier: async () => estAdmin } },
        provideRouter([
          { path: 'admin', component: Page, canActivate: [adminGuard] },
          { path: 'collection', component: Page },
        ]),
      ],
    });
    await RouterTestingHarness.create('/admin');
    return TestBed.inject(Router).url;
  }

  it('laisse entrer le super-admin', async () => {
    expect(await naviguer(true)).toBe('/admin');
  });

  it("renvoie les autres à l'accueil", async () => {
    expect(await naviguer(false)).toBe('/collection');
  });
});

describe('adminEnProductionGuard', () => {
  async function naviguer(options: {
    developpement: boolean;
    connecte: boolean;
    estAdmin: boolean;
  }): Promise<string> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: MODE_DEVELOPPEMENT, useValue: options.developpement },
        {
          provide: AuthService,
          useValue: { attendrePret: async () => undefined, connecte: () => options.connecte },
        },
        { provide: AdminService, useValue: { verifier: async () => options.estAdmin } },
        provideRouter([
          { path: 'ocr-bench', component: Page, canActivate: [adminEnProductionGuard] },
          { path: 'collection', component: Page },
          { path: 'connexion', component: Page },
        ]),
      ],
    });
    await RouterTestingHarness.create('/ocr-bench');
    return TestBed.inject(Router).url;
  }

  it('laisse tout le monde entrer en développement', async () => {
    expect(await naviguer({ developpement: true, connecte: false, estAdmin: false })).toBe(
      '/ocr-bench',
    );
  });

  it('laisse entrer le super-admin en production', async () => {
    expect(await naviguer({ developpement: false, connecte: true, estAdmin: true })).toBe(
      '/ocr-bench',
    );
  });

  it("renvoie un utilisateur qui n'est pas super-admin à l'accueil", async () => {
    expect(await naviguer({ developpement: false, connecte: true, estAdmin: false })).toBe(
      '/collection',
    );
  });

  it('envoie un visiteur à la connexion', async () => {
    expect(await naviguer({ developpement: false, connecte: false, estAdmin: false })).toBe(
      '/connexion?retour=%2Focr-bench',
    );
  });
});
