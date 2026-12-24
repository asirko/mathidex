import { describe, expect, it } from 'vitest';

import { adressesLocales, premierPortLibre } from './reseau.mjs';

describe('adressesLocales', () => {
  it('garde les IPv4 du réseau local', () => {
    expect(
      adressesLocales({
        lo: [{ family: 'IPv4', internal: true, address: '127.0.0.1' }],
        wifi: [
          { family: 'IPv6', internal: false, address: 'fe80::1' },
          { family: 'IPv4', internal: false, address: '192.168.1.20' },
        ],
        apipa: [{ family: 4, internal: false, address: '169.254.3.4' }],
      }),
    ).toEqual(['192.168.1.20']);
  });
});

describe('premierPortLibre', () => {
  it('saute les ports occupés', async () => {
    expect(await premierPortLibre(4200, async (p) => p === 4202)).toBe(4202);
  });

  it('abandonne après les essais', async () => {
    await expect(premierPortLibre(4200, async () => false, 3)).rejects.toThrow('4200 à 4202');
  });
});
