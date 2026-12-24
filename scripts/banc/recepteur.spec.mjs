import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  DOSSIER_PHOTOS,
  ErreurRequete,
  FICHIER_EVALUATIONS,
  creerGestionnaire,
  decoderPhoto,
  enregistrerExemple,
  nomPhoto,
  validerEvaluation,
} from './recepteur.mjs';

const JPEG = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64')}`;
const DATE = new Date(2026, 11, 24, 15, 30, 12);

describe('nomPhoto', () => {
  it('date et heure locales', () => {
    expect(nomPhoto(DATE, 'jpg', () => false)).toBe('BANC-20261224-153012.jpg');
  });

  it('suffixe si le nom est pris', () => {
    const pris = new Set(['BANC-20261224-153012.jpg', 'BANC-20261224-153012-2.jpg']);
    expect(nomPhoto(DATE, 'jpg', (n) => pris.has(n))).toBe('BANC-20261224-153012-3.jpg');
  });
});

describe('decoderPhoto', () => {
  it('décode un JPEG', () => {
    const { octets, extension } = decoderPhoto(JPEG);
    expect(extension).toBe('jpg');
    expect([...octets]).toEqual([0xff, 0xd8, 0xff, 0xd9]);
  });

  it('refuse autre chose qu’une image', () => {
    expect(() => decoderPhoto('data:text/html;base64,PGI+')).toThrow(ErreurRequete);
    expect(() => decoderPhoto(undefined)).toThrow(ErreurRequete);
    expect(() => decoderPhoto('data:image/jpeg;base64,')).toThrow(ErreurRequete);
  });
});

describe('validerEvaluation', () => {
  it('garde l’évaluation, commentaire nettoyé', () => {
    expect(validerEvaluation({ tcgdexId: 'sv10-033', commentaire: ' reflet ', rang: 1 })).toEqual({
      tcgdexId: 'sv10-033',
      commentaire: 'reflet',
      rang: 1,
    });
  });

  it('accepte une carte introuvable', () => {
    expect(validerEvaluation({ tcgdexId: null }).tcgdexId).toBeNull();
  });

  it('refuse un identifiant ou un commentaire invalide', () => {
    expect(() => validerEvaluation({ tcgdexId: '../x' })).toThrow(ErreurRequete);
    expect(() => validerEvaluation({ tcgdexId: 'a', commentaire: 'x'.repeat(2001) })).toThrow(
      ErreurRequete,
    );
    expect(() => validerEvaluation([])).toThrow(ErreurRequete);
  });
});

describe('enregistrement', () => {
  let racine;

  beforeEach(() => {
    racine = mkdtempSync(path.join(tmpdir(), 'banc-'));
  });

  afterEach(() => {
    rmSync(racine, { recursive: true, force: true });
  });

  const evaluations = () =>
    JSON.parse(readFileSync(path.join(racine, FICHIER_EVALUATIONS), 'utf8'));

  it('écrit la photo et ajoute l’évaluation à la suite', () => {
    enregistrerExemple(racine, { photo: JPEG, evaluation: { tcgdexId: 'sv10-033' } }, DATE);
    const ecrite = enregistrerExemple(
      racine,
      { photo: JPEG, evaluation: { tcgdexId: null, photo: 'ignoré.jpg' } },
      DATE,
    );
    expect(ecrite.photo).toBe('BANC-20261224-153012-2.jpg');
    expect(existsSync(path.join(racine, DOSSIER_PHOTOS, 'BANC-20261224-153012.jpg'))).toBe(true);
    expect(evaluations().map((e) => [e.photo, e.tcgdexId])).toEqual([
      ['BANC-20261224-153012.jpg', 'sv10-033'],
      ['BANC-20261224-153012-2.jpg', null],
    ]);
  });

  it('répond par HTTP : état, enregistrement, liste, erreurs', async () => {
    const serveur = createServer(creerGestionnaire(racine));
    await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${serveur.address().port}/banc-api`;
    try {
      expect(await (await fetch(`${base}/etat`)).json()).toEqual({ ok: true, exemples: 0 });
      const cree = await fetch(`${base}/exemples`, {
        method: 'POST',
        body: JSON.stringify({ photo: JPEG, evaluation: { tcgdexId: 'sv10-033' } }),
      });
      expect(cree.status).toBe(201);
      const liste = await (await fetch(`${base}/evaluations`)).json();
      expect(liste).toHaveLength(1);
      expect(liste[0].tcgdexId).toBe('sv10-033');
      const refus = await fetch(`${base}/exemples`, { method: 'POST', body: '{"photo":"x"}' });
      expect(refus.status).toBe(400);
      expect((await fetch(`${base}/autre`)).status).toBe(404);
    } finally {
      serveur.close();
    }
  });
});
