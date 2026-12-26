import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  OnInit,
  inject,
  signal,
} from '@angular/core';

import { Router } from '@angular/router';

import { classerErreurVerification } from '../../core/acces';
import { URL_ACCUEIL } from '../../core/auth.guards';
import { AuthService } from '../../core/auth.service';
import { CollectionActiveService } from '../../core/collection-active.service';
import { LIBELLES_ROLE } from '../../data/collections/collections.models';
import { InvitationService } from '../../data/invitations/invitation.service';
import {
  Invitation,
  InvitationRefusee,
  RoleInvite,
  estRefusDesRegles,
  expirationInvitation,
} from '../../data/invitations/invitations.models';
import {
  Membre,
  ROLES_INVITATION,
  invitationsMembresEnAttente,
  peutChangerRole,
  peutRecevoirPropriete,
  peutRetirer,
} from '../../data/membres/membres.models';
import { MembresService } from '../../data/membres/membres.service';
import { texteExpireDans } from '../admin/admin.textes';
import { donneesPartageMembre, texteRetrait, texteTransfert } from './membres.textes';

/** Invitation affichée, avec son lien. */
interface LigneInvitation {
  jeton: string;
  role: RoleInvite;
  libelleRole: string;
  lien: string;
  expiration: string;
}

/** Message d'erreur affiché sur la page. */
function messageErreur(erreur: unknown): string {
  if (erreur instanceof InvitationRefusee) return erreur.message;
  if (estRefusDesRegles(erreur)) return "Refusé : tu n'es pas propriétaire de cette collection.";
  return classerErreurVerification(erreur) === 'reseau'
    ? "Pas d'Internet. Vérifie la connexion, puis réessaie."
    : "Ça n'a pas marché. Réessaie dans un moment.";
}

/**
 * Page « Membres » du propriétaire de la collection active (E4-11, ADR 0024), dans la
 * coquille : membres et rôles, changement de rôle éditeur ↔ lecteur (ADR 0039), retrait
 * d'un membre (jamais soi-même), invitation en
 * éditeur ou en lecteur avec un lien à copier ou partager, invitations en attente et
 * révocation. Style global : layout `l-admin`, modules `panneau`, `champ`, `bouton`,
 * `puce` (ADR 0015).
 */
@Component({
  selector: 'app-membres-page',
  templateUrl: './membres.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MembresPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly collections = inject(CollectionActiveService);
  private readonly membresService = inject(MembresService);
  private readonly invitations = inject(InvitationService);
  private readonly navigateur = inject(DOCUMENT).defaultView?.navigator;
  private readonly router = inject(Router);

  protected readonly libellesRole = LIBELLES_ROLE;
  protected readonly rolesInvitation = ROLES_INVITATION;
  protected readonly peutRetirer = peutRetirer;
  protected readonly peutChangerRole = peutChangerRole;
  protected readonly peutRecevoirPropriete = peutRecevoirPropriete;
  protected readonly texteTransfert = texteTransfert;
  protected readonly texteRetrait = texteRetrait;
  /** La feuille de partage du système existe (tablette, téléphone). */
  protected readonly partageDisponible = typeof this.navigateur?.share === 'function';
  /** Collection active à l'ouverture de la page (la garde exige d'en être `owner`). */
  protected readonly collection = this.collections.active();

  // Membres
  protected readonly membres = signal<Membre[] | null>(null);
  protected readonly erreurMembres = signal<string | null>(null);
  /** uid dont le retrait attend confirmation, ou en cours. */
  protected readonly retraitAConfirmer = signal<string | null>(null);
  protected readonly retrait = signal(false);
  protected readonly erreurRetrait = signal<string | null>(null);
  /** uid dont le rôle est en train de changer (ADR 0039). */
  protected readonly changementRole = signal<string | null>(null);
  protected readonly erreurRole = signal<{ uid: string; message: string } | null>(null);
  /** uid à qui donner la collection, en attente de confirmation (ADR 0043). */
  protected readonly transfertAConfirmer = signal<string | null>(null);
  protected readonly transfert = signal(false);
  protected readonly erreurTransfert = signal<string | null>(null);

  // Invitation
  protected readonly role = signal<RoleInvite>('viewer');
  protected readonly creation = signal(false);
  protected readonly erreurCreation = signal<string | null>(null);
  /** Invitation tout juste créée, mise en avant avec son lien. */
  protected readonly nouvelle = signal<LigneInvitation | null>(null);

  // Invitations en attente
  protected readonly enAttente = signal<LigneInvitation[] | null>(null);
  protected readonly erreurListe = signal<string | null>(null);
  /** Jeton dont la révocation attend confirmation, ou en cours. */
  protected readonly aConfirmer = signal<string | null>(null);
  protected readonly revocation = signal(false);
  protected readonly erreurRevocation = signal<string | null>(null);
  /** Jeton dont le lien vient d'être copié (« Copié ! »). */
  protected readonly copie = signal<string | null>(null);

  ngOnInit(): void {
    void this.chargerMembres();
    void this.chargerInvitations();
  }

  // -----------------------------------------------------------------------------------------
  // Membres
  // -----------------------------------------------------------------------------------------

  protected async chargerMembres(): Promise<void> {
    const uid = this.auth.utilisateur()?.uid;
    if (!uid || !this.collection) return;
    this.erreurMembres.set(null);
    try {
      this.membres.set(await this.membresService.membres(this.collection.id, uid));
    } catch (erreur) {
      this.erreurMembres.set(messageErreur(erreur));
    }
  }

  protected demanderRetrait(uid: string): void {
    this.erreurRetrait.set(null);
    this.transfertAConfirmer.set(null);
    this.retraitAConfirmer.set(uid);
  }

  protected annulerRetrait(): void {
    this.retraitAConfirmer.set(null);
  }

  protected async retirer(membre: Membre): Promise<void> {
    if (this.retrait() || !this.collection || !peutRetirer(membre)) return;
    this.retrait.set(true);
    try {
      await this.membresService.retirer(this.collection.id, membre.uid);
      this.retraitAConfirmer.set(null);
      await this.chargerMembres();
    } catch (erreur) {
      this.erreurRetrait.set(messageErreur(erreur));
    } finally {
      this.retrait.set(false);
    }
  }

  /**
   * Passe un membre en éditeur ou en lecteur. Sa ligne est mise à jour sur place, sans
   * retrier la liste : elle ne saute pas sous le doigt.
   */
  protected async changerRole(membre: Membre, role: RoleInvite): Promise<void> {
    if (this.changementRole() || !this.collection) return;
    if (!peutChangerRole(membre) || membre.role === role) return;
    this.changementRole.set(membre.uid);
    this.erreurRole.set(null);
    try {
      await this.membresService.changerRole(this.collection.id, membre.uid, role);
      this.membres.update(
        (liste) => liste?.map((m) => (m.uid === membre.uid ? { ...m, role } : m)) ?? liste,
      );
    } catch (erreur) {
      this.erreurRole.set({ uid: membre.uid, message: messageErreur(erreur) });
    } finally {
      this.changementRole.set(null);
    }
  }

  protected demanderTransfert(uid: string): void {
    this.erreurTransfert.set(null);
    this.retraitAConfirmer.set(null);
    this.transfertAConfirmer.set(uid);
  }

  protected annulerTransfert(): void {
    this.transfertAConfirmer.set(null);
  }

  /**
   * Donne la collection à `membre` (ADR 0043). Le rôle de l'utilisateur passe à éditeur :
   * la liste des collections est relue, puis retour à la collection, cette page étant
   * réservée au propriétaire.
   */
  protected async transferer(membre: Membre): Promise<void> {
    const uid = this.auth.utilisateur()?.uid;
    if (this.transfert() || !uid || !this.collection || !peutRecevoirPropriete(membre)) return;
    this.transfert.set(true);
    try {
      await this.membresService.transferer(this.collection.id, uid, membre.uid);
    } catch (erreur) {
      this.erreurTransfert.set(messageErreur(erreur));
      this.transfert.set(false);
      return;
    }
    await this.collections.recharger();
    await this.router.navigateByUrl(URL_ACCUEIL);
  }

  // -----------------------------------------------------------------------------------------
  // Invitations
  // -----------------------------------------------------------------------------------------

  protected choisirRole(role: RoleInvite): void {
    this.role.set(role);
    this.erreurCreation.set(null);
  }

  protected async inviter(evenement?: Event): Promise<void> {
    evenement?.preventDefault();
    const utilisateur = this.auth.utilisateur();
    if (this.creation() || !utilisateur || !this.collection) return;
    this.creation.set(true);
    this.erreurCreation.set(null);
    try {
      const role = this.role();
      const maintenant = new Date();
      const creee = await this.invitations.inviterMembre(
        { id: this.collection.id, name: this.collection.name },
        role,
        utilisateur,
        maintenant,
      );
      this.nouvelle.set({
        jeton: creee.jeton,
        role,
        libelleRole: LIBELLES_ROLE[role],
        lien: creee.lien,
        expiration: texteExpireDans(expirationInvitation(maintenant), maintenant),
      });
      void this.chargerInvitations();
    } catch (erreur) {
      this.erreurCreation.set(messageErreur(erreur));
    } finally {
      this.creation.set(false);
    }
  }

  protected async copier(ligne: LigneInvitation): Promise<void> {
    try {
      await this.navigateur?.clipboard.writeText(ligne.lien);
      this.copie.set(ligne.jeton);
    } catch {
      // Presse-papiers refusé : le lien reste affiché, sélectionnable à la main.
      this.copie.set(null);
    }
  }

  protected async partager(ligne: LigneInvitation): Promise<void> {
    if (!this.collection) return;
    try {
      await this.navigateur?.share(
        donneesPartageMembre(this.collection.name, ligne.role, ligne.lien),
      );
    } catch {
      // Partage annulé ou impossible : rien à signaler, le lien reste copiable.
    }
  }

  protected demanderRevocation(jeton: string): void {
    this.erreurRevocation.set(null);
    this.aConfirmer.set(jeton);
  }

  protected annulerRevocation(): void {
    this.aConfirmer.set(null);
  }

  protected async revoquer(jeton: string): Promise<void> {
    if (this.revocation()) return;
    this.revocation.set(true);
    try {
      await this.invitations.revoquer(jeton);
      this.aConfirmer.set(null);
      if (this.nouvelle()?.jeton === jeton) this.nouvelle.set(null);
      await this.chargerInvitations();
    } catch (erreur) {
      this.erreurRevocation.set(messageErreur(erreur));
    } finally {
      this.revocation.set(false);
    }
  }

  protected async chargerInvitations(): Promise<void> {
    const uid = this.auth.utilisateur()?.uid;
    if (!uid || !this.collection) return;
    this.erreurListe.set(null);
    try {
      const maintenant = new Date();
      const toutes = await this.invitations.mesInvitations(uid);
      this.enAttente.set(
        invitationsMembresEnAttente(toutes, this.collection.id, maintenant).map((i) =>
          this.ligne(i, maintenant),
        ),
      );
    } catch (erreur) {
      this.erreurListe.set(messageErreur(erreur));
    }
  }

  private ligne(invitation: Invitation, maintenant: Date): LigneInvitation {
    const role: RoleInvite = invitation.role === 'editor' ? 'editor' : 'viewer';
    return {
      jeton: invitation.jeton,
      role,
      libelleRole: LIBELLES_ROLE[role],
      lien: this.invitations.lien(invitation.jeton),
      expiration: texteExpireDans(invitation.expiresAt, maintenant),
    };
  }
}
