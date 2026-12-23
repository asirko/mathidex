import { detailRole, messageStatut, phraseInvitation, texteExpiration } from './invitation.textes';

describe('phraseInvitation', () => {
  const base = { collectionName: 'Zoé', createdByName: 'Papa' };

  it('invitation dans une collection, avec le rôle en minuscules', () => {
    expect(phraseInvitation({ ...base, kind: 'member', role: 'viewer' })).toBe(
      "Papa t'invite à rejoindre la collection « Zoé » en tant que lecteur.",
    );
    expect(phraseInvitation({ ...base, kind: 'member', role: 'editor' })).toBe(
      "Papa t'invite à rejoindre la collection « Zoé » en tant que éditeur.",
    );
  });

  it('invitation « nouvelle collection »', () => {
    expect(phraseInvitation({ ...base, kind: 'collection', role: 'owner' })).toBe(
      "Papa t'invite à créer la collection « Zoé ».",
    );
  });

  it('auteur sans nom', () => {
    expect(
      phraseInvitation({ ...base, createdByName: '  ', kind: 'collection', role: 'owner' }),
    ).toBe("Quelqu'un t'invite à créer la collection « Zoé ».");
  });
});

describe('detailRole', () => {
  it('explique ce que permet chaque rôle', () => {
    expect(detailRole({ role: 'owner' })).toContain('Ce sera ta collection');
    expect(detailRole({ role: 'editor' })).toContain('ajouter des cartes');
    expect(detailRole({ role: 'viewer' })).toContain('sans les modifier');
  });
});

describe('texteExpiration', () => {
  it("donne le jour et l'heure dans le fuseau demandé", () => {
    const date = new Date('2026-12-30T13:05:00Z');
    expect(texteExpiration(date, 'Europe/Paris')).toBe(
      "Valable jusqu'au mercredi 30 décembre à 14:05.",
    );
  });
});

describe('messageStatut', () => {
  it('reprend les messages de refus du service', () => {
    expect(messageStatut('expiree')).toEqual({
      titre: 'Invitation expirée',
      detail: 'Cette invitation a expiré. Demande un nouveau lien.',
    });
    expect(messageStatut('utilisee').titre).toBe('Invitation déjà utilisée');
    expect(messageStatut('introuvable').titre).toBe('Invitation introuvable');
  });

  it('déjà membre : propose d’ouvrir la collection', () => {
    expect(messageStatut('dejaMembre')).toEqual({
      titre: 'Tu fais déjà partie de cette collection',
      detail: "Pas besoin d'invitation : ouvre-la directement.",
    });
  });
});
