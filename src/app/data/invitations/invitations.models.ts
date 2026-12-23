/**
 * Invitations par lien (ADR 0024) : `invitations/{jeton}`. Fonctions pures, sans Angular
 * ni Firebase : elles sont aussi utilisées par les tests des règles (tests/rules/).
 */

import type { Role } from '../collections/collections.models';

/** `collection` : nouvelle collection (super-admin) ; `member` : entrer dans une collection. */
export type TypeInvitation = 'collection' | 'member';

/** Rôles qu'un `owner` peut donner : jamais `owner`. */
export type RoleInvite = 'editor' | 'viewer';

/** Durée de validité maximale d'une invitation (règles : `expiresAt <= request.time + 7 j`). */
export const DUREE_INVITATION_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Marge retirée aux 7 jours : l'expiration est calculée avec l'horloge de l'appareil, mais
 * comparée par les règles à l'heure du serveur. Une tablette en avance de quelques minutes
 * verrait sinon sa création refusée.
 */
export const MARGE_HORLOGE_MS = 10 * 60 * 1000;

/** Taille du jeton : 32 octets aléatoires, soit 43 caractères en base64url sans remplissage. */
export const OCTETS_JETON = 32;

const MOTIF_JETON = /^[A-Za-z0-9_-]{43}$/;

/**
 * Longueur maximale des textes acceptée par les règles (`isShortString`). `size()` y compte
 * les unités UTF-16, comme `String.length` : un emoji en vaut deux.
 */
export const LONGUEUR_MAX_TEXTE = 100;

/** Source d'aléa : `n` octets ; `crypto.getRandomValues` par défaut. */
export type Aleatoire = (n: number) => Uint8Array;

export const aleatoireCrypto: Aleatoire = (n) => crypto.getRandomValues(new Uint8Array(n));

/** Utilisateur Firebase connecté, réduit à ce dont les invitations ont besoin. */
export interface Utilisateur {
  uid: string;
  email: string | null;
  displayName: string | null;
}

/** Invitation lue dans Firestore. */
export interface Invitation {
  jeton: string;
  kind: TypeInvitation;
  collectionId: string;
  collectionName: string;
  role: Role;
  createdBy: string;
  createdByName: string;
  /** `null` tant que l'heure serveur n'est pas connue (écriture locale en attente). */
  createdAt: Date | null;
  expiresAt: Date;
  usedBy: string | null;
  usedAt: Date | null;
}

/** Données écrites à la création ; `createdAt` est ajouté à l'écriture (heure serveur). */
export interface DonneesNouvelleInvitation {
  kind: TypeInvitation;
  collectionId: string;
  collectionName: string;
  role: Role;
  createdBy: string;
  createdByName: string;
  expiresAt: Date;
  usedBy: null;
  usedAt: null;
}

/** Raison pour laquelle une invitation ne peut pas être créée ou acceptée. */
export type RaisonRefus = 'introuvable' | 'expiree' | 'utilisee' | 'dejaMembre' | 'invalide';

/** Erreur levée avant toute écriture, avec un message affichable. */
export class InvitationRefusee extends Error {
  constructor(
    readonly raison: RaisonRefus,
    message = messageRefus(raison),
  ) {
    super(message);
    this.name = 'InvitationRefusee';
  }
}

/** Message français d'un refus. */
export function messageRefus(raison: RaisonRefus): string {
  switch (raison) {
    case 'introuvable':
      return "Cette invitation n'existe pas, ou elle a été annulée.";
    case 'expiree':
      return 'Cette invitation a expiré. Demande un nouveau lien.';
    case 'utilisee':
      return 'Cette invitation a déjà servi. Demande un nouveau lien.';
    case 'dejaMembre':
      return 'Tu fais déjà partie de cette collection.';
    case 'invalide':
      return 'Cette invitation est invalide.';
  }
}

/** Vrai si l'erreur Firestore est un refus des règles (`permission-denied`). */
export function estRefusDesRegles(erreur: unknown): boolean {
  return (erreur as { code?: unknown } | null)?.code === 'permission-denied';
}

// -------------------------------------------------------------------------------------------
// Jeton et lien
// -------------------------------------------------------------------------------------------

/** Encodage base64url sans remplissage (RFC 4648, § 5). */
export function encoderBase64Url(octets: Uint8Array): string {
  let binaire = '';
  for (const octet of octets) binaire += String.fromCharCode(octet);
  return btoa(binaire).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Jeton d'invitation : 32 octets aléatoires en base64url (43 caractères). */
export function genererJeton(aleatoire: Aleatoire = aleatoireCrypto): string {
  const octets = aleatoire(OCTETS_JETON);
  if (octets.length !== OCTETS_JETON) throw new Error('Aléa insuffisant pour le jeton.');
  return encoderBase64Url(octets);
}

/** Vrai si `valeur` a la forme d'un jeton (même motif que les règles). */
export function estJeton(valeur: unknown): valeur is string {
  return typeof valeur === 'string' && MOTIF_JETON.test(valeur);
}

const ALPHABET_ID = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const LONGUEUR_ID = 20;
/** Plus grand multiple de 62 sous 256 : au-delà, l'octet est rejeté (pas de biais). */
const LIMITE_OCTET = 256 - (256 % ALPHABET_ID.length);

/**
 * Id d'une collection pas encore créée (invitation « collection ») : 20 caractères
 * alphanumériques, comme les id automatiques de Firestore.
 */
export function genererIdCollection(aleatoire: Aleatoire = aleatoireCrypto): string {
  let id = '';
  while (id.length < LONGUEUR_ID) {
    for (const octet of aleatoire(LONGUEUR_ID * 2)) {
      if (octet < LIMITE_OCTET && id.length < LONGUEUR_ID) {
        id += ALPHABET_ID[octet % ALPHABET_ID.length];
      }
    }
  }
  return id;
}

/**
 * Lien à envoyer : `<origine>/invitation/<jeton>` (le jeton est dans le chemin, pas dans
 * une requête). `origine` est celle de l'app, par exemple `https://mathidex.fr`.
 */
export function lienInvitation(origine: string, jeton: string): string {
  if (!estJeton(jeton)) throw new InvitationRefusee('invalide');
  return `${origine.replace(/\/+$/, '')}/invitation/${jeton}`;
}

// -------------------------------------------------------------------------------------------
// Lecture et validité
// -------------------------------------------------------------------------------------------

/** Date d'un `Timestamp` Firestore (ou d'une `Date`) ; `null` sinon. */
export function versDate(valeur: unknown): Date | null {
  if (valeur instanceof Date) return Number.isNaN(valeur.getTime()) ? null : valeur;
  const toDate = (valeur as { toDate?: unknown } | null)?.toDate;
  if (typeof toDate !== 'function') return null;
  const date: unknown = toDate.call(valeur);
  return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null;
}

function texteNonVide(valeur: unknown): valeur is string {
  return typeof valeur === 'string' && valeur !== '';
}

/** Type et rôle cohérents : `owner` pour `collection`, `editor` ou `viewer` pour `member`. */
function typeEtRole(kind: unknown, role: unknown): { kind: TypeInvitation; role: Role } | null {
  if (kind === 'collection' && role === 'owner') return { kind, role };
  if (kind === 'member' && (role === 'editor' || role === 'viewer')) return { kind, role };
  return null;
}

/** Convertit un document `invitations/{jeton}` ; `null` s'il est mal formé. */
export function versInvitation(jeton: string, donnees: unknown): Invitation | null {
  if (typeof donnees !== 'object' || donnees === null) return null;
  const d = donnees as Record<string, unknown>;
  const typeRole = typeEtRole(d['kind'], d['role']);
  const expiresAt = versDate(d['expiresAt']);
  const usedBy = d['usedBy'];
  if (
    !typeRole ||
    !texteNonVide(d['collectionId']) ||
    !texteNonVide(d['collectionName']) ||
    !texteNonVide(d['createdBy']) ||
    typeof d['createdByName'] !== 'string' ||
    !expiresAt ||
    (usedBy !== null && !texteNonVide(usedBy))
  ) {
    return null;
  }
  return {
    jeton,
    ...typeRole,
    collectionId: d['collectionId'],
    collectionName: d['collectionName'],
    createdBy: d['createdBy'],
    createdByName: d['createdByName'],
    createdAt: versDate(d['createdAt']),
    expiresAt,
    usedBy,
    usedAt: versDate(d['usedAt']),
  };
}

/** Validité d'une invitation : comme les règles, elle expire à `expiresAt` pile. */
export type EtatInvitation = 'valide' | 'expiree' | 'utilisee';

export function etatInvitation(invitation: Invitation, maintenant: Date): EtatInvitation {
  if (invitation.usedBy !== null) return 'utilisee';
  if (maintenant.getTime() >= invitation.expiresAt.getTime()) return 'expiree';
  return 'valide';
}

/** Invitations encore utilisables (ni utilisées ni expirées). */
export function invitationsEnAttente(
  invitations: readonly Invitation[],
  maintenant: Date,
): Invitation[] {
  return invitations.filter((i) => etatInvitation(i, maintenant) === 'valide');
}

/** Tri pour l'affichage : les plus récentes d'abord (une création en attente en tête). */
export function trierInvitations(invitations: readonly Invitation[]): Invitation[] {
  const date = (i: Invitation) => i.createdAt?.getTime() ?? Number.POSITIVE_INFINITY;
  return [...invitations].sort((a, b) => date(b) - date(a) || a.jeton.localeCompare(b.jeton));
}

// -------------------------------------------------------------------------------------------
// Écritures préparées
// -------------------------------------------------------------------------------------------

/** Texte d'au plus 100 unités UTF-16, sans espaces autour ni emoji coupé en deux. */
function tronquer(texte: string): string {
  let resultat = '';
  for (const caractere of texte.trim()) {
    if (resultat.length + caractere.length > LONGUEUR_MAX_TEXTE) break;
    resultat += caractere;
  }
  return resultat.trim();
}

/**
 * Nom affiché d'un utilisateur, enregistré dans `createdByName` ou `memberNames` : son nom
 * Google, sinon le début de son e-mail, sinon « Sans nom ». Jamais vide, au plus 100
 * caractères (règles : `isShortString`).
 */
export function nomAffiche(utilisateur: Pick<Utilisateur, 'displayName' | 'email'>): string {
  const nom = tronquer(utilisateur.displayName ?? '');
  if (nom) return nom;
  const debutEmail = tronquer((utilisateur.email ?? '').split('@')[0]);
  return debutEmail || 'Sans nom';
}

/** Clé du document `allowedUsers` : l'e-mail en minuscules (règles : `email.lower()`). */
export function cleEmail(email: string): string {
  return email.toLowerCase();
}

/** Expiration d'une invitation créée à `maintenant` : 7 jours, moins la marge d'horloge. */
export function expirationInvitation(maintenant: Date): Date {
  return new Date(maintenant.getTime() + DUREE_INVITATION_MS - MARGE_HORLOGE_MS);
}

function nouvelleInvitation(
  champs: Pick<DonneesNouvelleInvitation, 'kind' | 'collectionId' | 'collectionName' | 'role'>,
  auteur: Utilisateur,
  maintenant: Date,
): DonneesNouvelleInvitation {
  return {
    ...champs,
    createdBy: auteur.uid,
    createdByName: nomAffiche(auteur),
    expiresAt: expirationInvitation(maintenant),
    usedBy: null,
    usedAt: null,
  };
}

/**
 * Invitation « nouvelle collection », créée par le super-admin : la personne qui l'accepte
 * crée la collection `idCollection`, nommée `nom`, et en devient `owner`.
 */
export function preparerInvitationCollection(
  nom: string,
  idCollection: string,
  auteur: Utilisateur,
  maintenant: Date,
): DonneesNouvelleInvitation {
  const nomPropre = nom.trim();
  if (!nomPropre || nomPropre.length > LONGUEUR_MAX_TEXTE) {
    throw new InvitationRefusee(
      'invalide',
      `Le nom de la collection doit faire entre 1 et ${LONGUEUR_MAX_TEXTE} caractères.`,
    );
  }
  return nouvelleInvitation(
    { kind: 'collection', collectionId: idCollection, collectionName: nomPropre, role: 'owner' },
    auteur,
    maintenant,
  );
}

/**
 * Invitation dans une collection dont l'auteur est `owner`, en `editor` ou `viewer`.
 * `collection.name` doit être le nom exact du document (les règles le comparent).
 */
export function preparerInvitationMembre(
  collection: { id: string; name: string },
  role: RoleInvite,
  auteur: Utilisateur,
  maintenant: Date,
): DonneesNouvelleInvitation {
  if (role !== 'editor' && role !== 'viewer') {
    throw new InvitationRefusee('invalide', 'On ne peut inviter qu’en éditeur ou en lecteur.');
  }
  return nouvelleInvitation(
    { kind: 'member', collectionId: collection.id, collectionName: collection.name, role },
    auteur,
    maintenant,
  );
}

/** Écriture dans `collections/{id}` à l'acceptation. */
export type EcritureCollection =
  /** Invitation « member » : ajout de `members.<uid>`, `memberNames.<uid>`, `lastInvitation`. */
  | { action: 'rejoindre'; id: string; uid: string; role: RoleInvite; nom: string; jeton: string }
  /** Invitation « collection » : création du document, l'invité en `owner`. */
  | {
      action: 'creer';
      id: string;
      donnees: {
        name: string;
        members: Record<string, Role>;
        memberNames: Record<string, string>;
        lastInvitation: string;
      };
    };

/**
 * Lot atomique de l'acceptation (ADR 0024) : invitation consommée (`usedBy`, et `usedAt` à
 * l'heure serveur), `allowedUsers/{e-mail}` = `{ invitation }`, puis la collection.
 */
export interface PlanAcceptation {
  jeton: string;
  uid: string;
  /** Id du document `allowedUsers`. */
  cleEmail: string;
  collection: EcritureCollection;
}

/**
 * Écritures de l'acceptation de `invitation` par `invite`. Lève `InvitationRefusee` si elle
 * est expirée ou déjà utilisée, ou si l'invité n'a pas d'e-mail. Le cas « déjà membre » se
 * vérifie avant, dans Firestore (`InvitationService.examiner`).
 */
export function preparerAcceptation(
  invitation: Invitation,
  invite: Utilisateur,
  maintenant: Date,
): PlanAcceptation {
  const etat = etatInvitation(invitation, maintenant);
  if (etat !== 'valide') throw new InvitationRefusee(etat);
  if (!invite.email) {
    throw new InvitationRefusee('invalide', 'Ton compte Google n’a pas d’adresse e-mail.');
  }
  const nom = nomAffiche(invite);
  const { jeton } = invitation;
  const collection: EcritureCollection =
    invitation.kind === 'collection'
      ? {
          action: 'creer',
          id: invitation.collectionId,
          donnees: {
            name: invitation.collectionName,
            members: { [invite.uid]: 'owner' },
            memberNames: { [invite.uid]: nom },
            lastInvitation: jeton,
          },
        }
      : {
          action: 'rejoindre',
          id: invitation.collectionId,
          uid: invite.uid,
          role: invitation.role === 'editor' ? 'editor' : 'viewer',
          nom,
          jeton,
        };
  return { jeton, uid: invite.uid, cleEmail: cleEmail(invite.email), collection };
}
