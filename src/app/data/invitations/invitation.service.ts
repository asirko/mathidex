import { DOCUMENT, Injectable, InjectionToken, inject } from '@angular/core';
import {
  FieldPath,
  Firestore,
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocsFromServer,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from '@angular/fire/firestore';

import { DocumentBrut } from '../collections/collections.service';
import {
  Aleatoire,
  DonneesNouvelleInvitation,
  EtatInvitation,
  Invitation,
  InvitationRefusee,
  PlanAcceptation,
  RoleInvite,
  Utilisateur,
  aleatoireCrypto,
  estJeton,
  etatInvitation,
  genererIdCollection,
  genererJeton,
  lienInvitation,
  preparerAcceptation,
  preparerInvitationCollection,
  preparerInvitationMembre,
  trierInvitations,
  versInvitation,
} from './invitations.models';

/** Accès minimal à Firestore pour les invitations, remplaçable dans les tests. */
export interface InvitationsFirestore {
  /** Crée `invitations/{jeton}`, avec `createdAt` à l'heure du serveur. */
  creer(jeton: string, donnees: DonneesNouvelleInvitation): Promise<void>;
  /** Données de `invitations/{jeton}`, lues sur le serveur ; `null` si absent. */
  lire(jeton: string): Promise<unknown>;
  /**
   * Invitations créées par `uid` (seule liste acceptée par les règles), lues sur le
   * serveur. Égalité sur un seul champ : pas d'index composite, le tri se fait ici.
   */
  listerCreeesPar(uid: string): Promise<DocumentBrut[]>;
  /** Applique le plan en un seul `writeBatch` : tout passe, ou rien. */
  accepter(plan: PlanAcceptation): Promise<void>;
  supprimer(jeton: string): Promise<void>;
  /**
   * Vrai si `uid` est membre de `collectionId`. Un refus des règles (pas en liste blanche,
   * pas membre, collection inexistante) vaut « non » ; les autres erreurs remontent.
   */
  estMembre(collectionId: string, uid: string): Promise<boolean>;
}

function estRefus(erreur: unknown): boolean {
  return (erreur as { code?: unknown } | null)?.code === 'permission-denied';
}

export const INVITATIONS_FIRESTORE = new InjectionToken<InvitationsFirestore>(
  'INVITATIONS_FIRESTORE',
  {
    providedIn: 'root',
    factory: () => {
      const firestore = inject(Firestore);
      const invitations = collection(firestore, 'invitations');
      return {
        creer: (jeton, donnees) =>
          setDoc(doc(invitations, jeton), { ...donnees, createdAt: serverTimestamp() }),
        lire: async (jeton) => {
          const snap = await getDocFromServer(doc(invitations, jeton));
          return snap.exists() ? snap.data() : null;
        },
        listerCreeesPar: async (uid) => {
          const snap = await getDocsFromServer(query(invitations, where('createdBy', '==', uid)));
          return snap.docs.map((d) => ({ id: d.id, donnees: d.data() }));
        },
        accepter: (plan) => {
          const lot = writeBatch(firestore);
          lot.update(doc(invitations, plan.jeton), {
            usedBy: plan.uid,
            usedAt: serverTimestamp(),
          });
          lot.set(doc(firestore, 'allowedUsers', plan.cleEmail), { invitation: plan.jeton });
          const ecriture = plan.collection;
          const ref = doc(firestore, 'collections', ecriture.id);
          if (ecriture.action === 'creer') {
            lot.set(ref, ecriture.donnees);
          } else {
            // FieldPath : l'uid est un segment, jamais interprété (points, etc.).
            lot.update(
              ref,
              new FieldPath('members', ecriture.uid),
              ecriture.role,
              new FieldPath('memberNames', ecriture.uid),
              ecriture.nom,
              'lastInvitation',
              ecriture.jeton,
            );
          }
          return lot.commit();
        },
        supprimer: (jeton) => deleteDoc(doc(invitations, jeton)),
        estMembre: async (collectionId, uid) => {
          try {
            const snap = await getDocFromServer(doc(firestore, 'collections', collectionId));
            const membres = snap.get('members') as Record<string, unknown> | undefined;
            return snap.exists() && typeof membres?.[uid] === 'string';
          } catch (erreur) {
            if (estRefus(erreur)) return false;
            throw erreur;
          }
        },
      };
    },
  },
);

/** Origine de l'app (`https://mathidex.fr`), pour construire les liens d'invitation. */
export const ORIGINE_APP = new InjectionToken<string>('ORIGINE_APP', {
  providedIn: 'root',
  factory: () => inject(DOCUMENT).location.origin,
});

/** Source d'aléa des jetons et des id de collection, remplaçable dans les tests. */
export const ALEATOIRE = new InjectionToken<Aleatoire>('ALEATOIRE', {
  providedIn: 'root',
  factory: () => aleatoireCrypto,
});

/** Invitation tout juste créée : son jeton et le lien à envoyer. */
export interface InvitationCreee {
  jeton: string;
  lien: string;
  collectionId: string;
}

/** Ce que la page d'invitation peut dire avant « Accepter ». */
export type ExamenInvitation =
  { statut: 'introuvable' } | { statut: EtatInvitation | 'dejaMembre'; invitation: Invitation };

/** Collection rejointe ou créée en acceptant une invitation. */
export interface CollectionRejointe {
  collectionId: string;
  collectionName: string;
  role: Invitation['role'];
}

/**
 * Invitations par lien (E4-08, ADR 0024). Les règles Firestore (E4-07) font la sécurité :
 * ce service prépare des écritures qu'elles acceptent, et refuse avant d'écrire ce qu'elles
 * refuseraient (invitation expirée, déjà utilisée, déjà membre).
 * Les utilisateurs sont passés en paramètre : l'invité n'est pas encore en liste blanche,
 * il n'est donc pas « connecté » au sens de `AuthService`.
 */
@Injectable({ providedIn: 'root' })
export class InvitationService {
  private readonly firestore = inject(INVITATIONS_FIRESTORE);
  private readonly origine = inject(ORIGINE_APP);
  private readonly aleatoire = inject(ALEATOIRE);

  /** Lien d'invitation d'un jeton, pour cette app. */
  lien(jeton: string): string {
    return lienInvitation(this.origine, jeton);
  }

  /**
   * Invitation « nouvelle collection » (super-admin seulement, d'après les règles) : la
   * personne qui l'accepte crée la collection `nom` et en devient propriétaire.
   */
  async creerInvitationCollection(
    nom: string,
    auteur: Utilisateur,
    maintenant = new Date(),
  ): Promise<InvitationCreee> {
    const idCollection = genererIdCollection(this.aleatoire);
    return this.creer(preparerInvitationCollection(nom, idCollection, auteur, maintenant));
  }

  /** Invitation dans une collection dont `auteur` est propriétaire, en éditeur ou lecteur. */
  async inviterMembre(
    collection: { id: string; name: string },
    role: RoleInvite,
    auteur: Utilisateur,
    maintenant = new Date(),
  ): Promise<InvitationCreee> {
    return this.creer(preparerInvitationMembre(collection, role, auteur, maintenant));
  }

  /** Invitation d'un jeton ; `null` si elle n'existe pas (ou plus) ou si le jeton est mal formé. */
  async lire(jeton: string): Promise<Invitation | null> {
    if (!estJeton(jeton)) return null;
    const donnees = await this.firestore.lire(jeton);
    return donnees === null ? null : versInvitation(jeton, donnees);
  }

  /**
   * État de l'invitation pour `invite`, sans rien écrire : introuvable, déjà membre
   * (prioritaire : il suffit d'ouvrir la collection), utilisée, expirée ou valide.
   */
  async examiner(
    jeton: string,
    invite: Pick<Utilisateur, 'uid'>,
    maintenant = new Date(),
  ): Promise<ExamenInvitation> {
    const invitation = await this.lire(jeton);
    if (!invitation) return { statut: 'introuvable' };
    if (await this.firestore.estMembre(invitation.collectionId, invite.uid)) {
      return { statut: 'dejaMembre', invitation };
    }
    return { statut: etatInvitation(invitation, maintenant), invitation };
  }

  /**
   * Accepte l'invitation en un seul lot (invitation consommée, liste blanche, collection).
   * Lève `InvitationRefusee` (voir `raison`) si elle est introuvable, expirée, déjà utilisée
   * ou si `invite` est déjà membre ; dans ce dernier cas, elle n'est pas consommée.
   */
  async accepter(
    jeton: string,
    invite: Utilisateur,
    maintenant = new Date(),
  ): Promise<CollectionRejointe> {
    const examen = await this.examiner(jeton, invite, maintenant);
    if (examen.statut !== 'valide') throw new InvitationRefusee(examen.statut);
    const { invitation } = examen;

    try {
      await this.firestore.accepter(preparerAcceptation(invitation, invite, maintenant));
    } catch (erreur) {
      // Refus des règles : l'invitation a pu servir, expirer ou être révoquée entre-temps.
      if (estRefus(erreur)) await this.expliquerRefus(jeton, invite);
      throw erreur;
    }
    return {
      collectionId: invitation.collectionId,
      collectionName: invitation.collectionName,
      role: invitation.role,
    };
  }

  /** Révoque une invitation qu'on a créée et qui n'a pas encore servi. */
  async revoquer(jeton: string): Promise<void> {
    if (!estJeton(jeton)) throw new InvitationRefusee('invalide');
    return this.firestore.supprimer(jeton);
  }

  /** Invitations créées par `uid`, les plus récentes d'abord (utilisées et expirées comprises). */
  async mesInvitations(uid: string): Promise<Invitation[]> {
    const documents = await this.firestore.listerCreeesPar(uid);
    return trierInvitations(
      documents
        .map((d) => versInvitation(d.id, d.donnees))
        .filter((i): i is Invitation => i !== null),
    );
  }

  private async creer(donnees: DonneesNouvelleInvitation): Promise<InvitationCreee> {
    const jeton = genererJeton(this.aleatoire);
    await this.firestore.creer(jeton, donnees);
    return { jeton, lien: this.lien(jeton), collectionId: donnees.collectionId };
  }

  /** Après un refus des règles, lève `InvitationRefusee` si l'état de l'invitation l'explique. */
  private async expliquerRefus(jeton: string, invite: Utilisateur): Promise<void> {
    let examen: ExamenInvitation;
    try {
      examen = await this.examiner(jeton, invite);
    } catch {
      return; // Relecture impossible : l'erreur d'origine remontera.
    }
    if (examen.statut !== 'valide') throw new InvitationRefusee(examen.statut);
  }
}
