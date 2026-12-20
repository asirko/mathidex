import { TestBed } from '@angular/core/testing';

import { CLE_THEME, lireChoixTheme, ThemeService } from './theme.service';

describe('lireChoixTheme', () => {
  it('accepte « clair » et « sombre »', () => {
    expect(lireChoixTheme('clair')).toBe('clair');
    expect(lireChoixTheme('sombre')).toBe('sombre');
  });

  it("ignore toute autre valeur : l'appli suit alors l'appareil", () => {
    expect(lireChoixTheme(null)).toBeNull();
    expect(lireChoixTheme('')).toBeNull();
    expect(lireChoixTheme('dark')).toBeNull();
  });
});

describe('ThemeService', () => {
  let appareilClair: boolean;
  let ecouteurs: ((e: { matches: boolean }) => void)[];

  function creer(): ThemeService {
    return TestBed.inject(ThemeService);
  }

  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
    appareilClair = false;
    ecouteurs = [];
    vi.stubGlobal('matchMedia', (requete: string) => ({
      matches: requete.includes('light') && appareilClair,
      addEventListener: (_: string, f: (e: { matches: boolean }) => void) => ecouteurs.push(f),
      removeEventListener: () => undefined,
    }));
    TestBed.resetTestingModule();
  });

  afterEach(() => vi.unstubAllGlobals());

  it("suit le réglage de l'appareil quand rien n'est choisi", () => {
    appareilClair = true;
    const theme = creer();
    expect(theme.choix()).toBeNull();
    expect(theme.actif()).toBe('clair');
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBeUndefined();
  });

  it("réagit quand l'appareil change de thème", () => {
    const theme = creer();
    expect(theme.actif()).toBe('sombre');
    ecouteurs.forEach((f) => f({ matches: true }));
    expect(theme.actif()).toBe('clair');
  });

  it('basculer force le thème opposé, le mémorise et le pose sur <html>', () => {
    const theme = creer();
    theme.basculer();
    TestBed.tick();
    expect(theme.actif()).toBe('clair');
    expect(localStorage.getItem(CLE_THEME)).toBe('clair');
    expect(document.documentElement.dataset['theme']).toBe('clair');

    theme.basculer();
    TestBed.tick();
    expect(theme.actif()).toBe('sombre');
    expect(document.documentElement.dataset['theme']).toBe('sombre');
  });

  it("reprend le choix mémorisé sur l'appareil", () => {
    localStorage.setItem(CLE_THEME, 'clair');
    expect(creer().actif()).toBe('clair');
  });
});
