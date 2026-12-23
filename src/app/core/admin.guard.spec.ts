import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { adminGuard } from './admin.guard';
import { AdminService } from './admin.service';
import { AuthService } from './auth.service';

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
