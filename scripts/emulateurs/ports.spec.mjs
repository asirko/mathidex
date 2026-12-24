import { describe, expect, it } from 'vitest';

import {
  PORTS_BASE,
  configAvecPorts,
  decalagesCandidats,
  lireDecalageImpose,
  pidsLsof,
  pidsNetstat,
  portsApp,
  portsPour,
} from './ports.mjs';

describe('portsPour', () => {
  it('décalage 0 : les ports de base', () => {
    expect(portsPour(0)).toEqual(PORTS_BASE);
  });

  it('décale tous les ports', () => {
    expect(portsPour(20)).toMatchObject({ auth: 9119, firestore: 8100, ui: 4020, hub: 4420 });
  });

  it('les plages des services ne se chevauchent pas', () => {
    const plages = Object.values(PORTS_BASE).map((p) => [p, p + 99]);
    for (const [a, finA] of plages) {
      for (const [b] of plages) {
        if (a !== b) expect(b < a || b > finA).toBe(true);
      }
    }
  });

  it('refuse un décalage hors limites', () => {
    expect(() => portsPour(100)).toThrow();
    expect(() => portsPour(-1)).toThrow();
    expect(() => portsPour(1.5)).toThrow();
  });
});

describe('decalagesCandidats', () => {
  it('imposé : lui seul', () => {
    expect(decalagesCandidats({ impose: 30 })).toEqual([30]);
  });

  it('le précédent en premier, puis les autres', () => {
    expect(decalagesCandidats({ precedent: 20 }).slice(0, 3)).toEqual([20, 0, 10]);
    expect(decalagesCandidats()).toHaveLength(10);
  });
});

describe('lireDecalageImpose', () => {
  it('variable, sinon .env, sinon null', () => {
    expect(lireDecalageImpose({ EMULATEURS_DECALAGE: '40' }, 'EMULATEURS_DECALAGE=10')).toBe(40);
    expect(lireDecalageImpose({}, 'A=1\nEMULATEURS_DECALAGE=10\n')).toBe(10);
    expect(lireDecalageImpose({}, '')).toBeNull();
  });

  it('refuse une valeur invalide', () => {
    expect(() => lireDecalageImpose({ EMULATEURS_DECALAGE: 'abc' })).toThrow();
  });
});

describe('configAvecPorts', () => {
  it('remplace les ports et garde le reste', () => {
    const config = {
      firestore: { rules: 'firestore.rules' },
      emulators: { auth: { port: 9099 }, ui: { enabled: true, port: 4000 }, singleProjectMode: true },
    };
    const resultat = configAvecPorts(config, portsPour(10));
    expect(resultat.firestore).toEqual({ rules: 'firestore.rules' });
    expect(resultat.emulators).toMatchObject({
      auth: { port: 9109 },
      firestore: { port: 8090 },
      hub: { port: 4410 },
      ui: { enabled: true, port: 4010 },
      singleProjectMode: true,
    });
    expect(config.emulators.auth.port).toBe(9099);
  });
});

describe('pidsNetstat', () => {
  const sortie = [
    '  Proto  Adresse locale         Adresse distante       État',
    '  TCP    127.0.0.1:8090         0.0.0.0:0              LISTENING       1234',
    '  TCP    [::1]:9109             [::]:0                 LISTENING       5678',
    '  TCP    127.0.0.1:8080         0.0.0.0:0              LISTENING       999',
    '  TCP    127.0.0.1:8090         127.0.0.1:50000        ESTABLISHED     1234',
  ].join('\r\n');

  it('garde les PID en écoute sur nos ports seulement', () => {
    expect(pidsNetstat(sortie, [8090, 9109]).sort()).toEqual([1234, 5678]);
    expect(pidsNetstat(sortie, [4000])).toEqual([]);
  });
});

describe('pidsLsof', () => {
  it('lit la sortie -F de lsof', () => {
    const sortie = 'p111\nn127.0.0.1:8090\np222\nn*:9109\np333\nn127.0.0.1:8080\n';
    expect(pidsLsof(sortie, [8090, 9109]).sort()).toEqual([111, 222]);
  });
});

describe('portsApp', () => {
  it('ports de l’état, sinon ceux de base', () => {
    expect(portsApp({ ports: portsPour(10) })).toEqual({ auth: 9109, firestore: 8090 });
    expect(portsApp(null)).toEqual({ auth: 9099, firestore: 8080 });
  });
});
