import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { ThemeService } from '../../core/theme.service';
import { Shell } from './shell';

@Component({ template: '' })
class PageVide {}

describe('Shell', () => {
  async function demarrer(url: string): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: '',
            component: Shell,
            children: [
              { path: 'collection', component: PageVide },
              { path: 'series', component: PageVide, data: { titre: 'Séries' } },
            ],
          },
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create(url);
    return harness.fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    localStorage.clear();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('propose les 3 entrées de navigation, Scanner au milieu', async () => {
    const el = await demarrer('/collection');
    const liens = [...el.querySelectorAll('nav a')].map((a) => a.textContent?.trim());
    expect(liens).toEqual(['Collection', 'Scanner', 'Séries']);
  });

  it('marque la page courante', async () => {
    const el = await demarrer('/series');
    const courant = el.querySelector('nav a[aria-current="page"]');
    expect(courant?.textContent?.trim()).toBe('Séries');
  });

  it("affiche le titre de la page, ou le logo s'il n'y en a pas", async () => {
    expect((await demarrer('/collection')).querySelector('h1')?.textContent?.trim()).toBe(
      'Mathidex',
    );
    TestBed.resetTestingModule();
    expect((await demarrer('/series')).querySelector('h1')?.textContent?.trim()).toBe('Séries');
  });

  it('le bouton de thème bascule entre clair et sombre', async () => {
    const el = await demarrer('/collection');
    const theme = TestBed.inject(ThemeService);
    expect(theme.actif()).toBe('sombre');
    el.querySelector<HTMLButtonElement>('header button')?.click();
    expect(theme.actif()).toBe('clair');
  });
});
