import type { Invitation } from '../../data/invitations/invitations.models';
import { donneesPartage, invitationsCollectionEnAttente, texteExpireDans } from './admin.textes';

describe('texteExpireDans', () => {
  const maintenant = new Date('2026-12-23T12:00:00Z');
  const dans = (ms: number) => new Date(maintenant.getTime() + ms);
  const H = 60 * 60 * 1000;

  it('en jours, heures, ou moins d’une heure', () => {
    expect(texteExpireDans(dans(6 * 24 * H + 23 * H), maintenant)).toBe('Expire dans 6 jours');
    expect(texteExpireDans(dans(24 * H), maintenant)).toBe('Expire dans 1 jour');
    expect(texteExpireDans(dans(5 * H + 1), maintenant)).toBe('Expire dans 5 heures');
    expect(texteExpireDans(dans(H), maintenant)).toBe('Expire dans 1 heure');
    expect(texteExpireDans(dans(59 * 60 * 1000), maintenant)).toBe(
      "Expire dans moins d'une heure",
    );
  });

  it('expirée à l’heure pile', () => {
    expect(texteExpireDans(maintenant, maintenant)).toBe('Expirée');
  });
});

describe('donneesPartage', () => {
  it('titre, texte avec le nom, et lien', () => {
    expect(donneesPartage('Zoé', 'https://x/invitation/j')).toEqual({
      title: 'Invitation Mathidex',
      text: expect.stringContaining('« Zoé »'),
      url: 'https://x/invitation/j',
    });
  });
});

describe('invitationsCollectionEnAttente', () => {
  const maintenant = new Date('2026-12-23T12:00:00Z');
  const base: Invitation = {
    jeton: 'a',
    kind: 'collection',
    collectionId: 'c',
    collectionName: 'Zoé',
    role: 'owner',
    createdBy: 'uid-papa',
    createdByName: 'Papa',
    createdAt: maintenant,
    expiresAt: new Date('2026-12-30T12:00:00Z'),
    usedBy: null,
    usedAt: null,
  };

  it('garde les invitations « collection » ni utilisées ni expirées', () => {
    const liste: Invitation[] = [
      base,
      { ...base, jeton: 'b', usedBy: 'uid-zoe' },
      { ...base, jeton: 'c', expiresAt: maintenant },
      { ...base, jeton: 'd', kind: 'member', role: 'viewer' },
    ];
    expect(invitationsCollectionEnAttente(liste, maintenant).map((i) => i.jeton)).toEqual(['a']);
  });
});
