import { describe, expect, it } from 'vitest';

import { estALire, tracesDans } from './outils.mjs';

describe('tracesDans', () => {
  it('trouve les comptes fictifs, le paramètre et le libellé de la connexion de test', () => {
    expect(tracesDans('a="proprietaire@example.com";b="compteTest"')).toEqual([
      '@example.com',
      'compteTest',
    ]);
    expect(tracesDans('<strong>Comptes de test (émulateurs)</strong>')).toEqual([
      'Comptes de test',
    ]);
    expect(tracesDans('{"sub":"google-test-lecteur"}')).toEqual(['google-test-']);
  });

  it('ne signale rien dans un build propre', () => {
    expect(tracesDans('connexionGoogle();signInWithPopup(auth,p)')).toEqual([]);
  });
});

describe('estALire', () => {
  it('lit le code, les styles et les pages, pas les images', () => {
    expect(estALire('main-ABC.js')).toBe(true);
    expect(estALire('styles-XYZ.css')).toBe(true);
    expect(estALire('index.html')).toBe(true);
    expect(estALire('icones/icone-192.png')).toBe(false);
  });
});
