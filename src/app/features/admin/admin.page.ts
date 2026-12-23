import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { classerErreurVerification } from '../../core/acces';
import { URL_ACCUEIL } from '../../core/auth.guards';
import { AuthService } from '../../core/auth.service';
import { InvitationService } from '../../data/invitations/invitation.service';
import {
  Invitation,
  InvitationRefusee,
  LONGUEUR_MAX_TEXTE,
  estRefusDesRegles,
  expirationInvitation,
} from '../../data/invitations/invitations.models';
import { donneesPartage, invitationsCollectionEnAttente, texteExpireDans } from './admin.textes';

/** Invitation affichée, avec son lien. */
interface LigneInvitation {
  jeton: string;
  nom: string;
  lien: string;
  expiration: string;
}

/** Message d'erreur affiché sur la page. */
function messageErreur(erreur: unknown): string {
  if (erreur instanceof InvitationRefusee) return erreur.message;
  if (estRefusDesRegles(erreur)) return "Refusé : ce compte n'est pas super-admin.";
  return classerErreurVerification(erreur) === 'reseau'
    ? "Pas d'Internet. Vérifie la connexion, puis réessaie."
    : "Ça n'a pas marché. Réessaie dans un moment.";
}

/**
 * Page super-admin (E4-10, ADR 0024), hors coquille : invitation « nouvelle collection »
 * (la personne qui l'accepte en devient propriétaire), lien à copier ou partager,
 * invitations en attente et révocation. Style global : layout `l-admin`, modules
 * `panneau`, `champ`, `bouton` (ADR 0015).
 */
@Component({
  selector: 'app-admin-page',
  imports: [RouterLink],
  templateUrl: './admin.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly invitations = inject(InvitationService);
  private readonly navigateur = inject(DOCUMENT).defaultView?.navigator;

  protected readonly accueil = URL_ACCUEIL;
  protected readonly longueurMax = LONGUEUR_MAX_TEXTE;
  /** La feuille de partage du système existe (tablette, téléphone). */
  protected readonly partageDisponible = typeof this.navigateur?.share === 'function';

  protected readonly nom = signal('');
  protected readonly creation = signal(false);
  protected readonly erreurCreation = signal<string | null>(null);
  /** Invitation tout juste créée, mise en avant avec son lien. */
  protected readonly nouvelle = signal<LigneInvitation | null>(null);

  protected readonly enAttente = signal<LigneInvitation[] | null>(null);
  protected readonly erreurListe = signal<string | null>(null);
  /** Jeton dont la révocation attend confirmation, ou en cours. */
  protected readonly aConfirmer = signal<string | null>(null);
  protected readonly revocation = signal(false);
  protected readonly erreurRevocation = signal<string | null>(null);
  /** Jeton dont le lien vient d'être copié (« Copié ! »). */
  protected readonly copie = signal<string | null>(null);

  ngOnInit(): void {
    void this.charger();
  }

  protected saisir(evenement: Event): void {
    this.nom.set((evenement.target as HTMLInputElement).value);
    this.erreurCreation.set(null);
  }

  protected async creer(evenement?: Event): Promise<void> {
    evenement?.preventDefault();
    const utilisateur = this.auth.utilisateur();
    if (this.creation() || !utilisateur || !this.nom().trim()) return;
    this.creation.set(true);
    this.erreurCreation.set(null);
    try {
      const nom = this.nom().trim();
      const maintenant = new Date();
      const creee = await this.invitations.creerInvitationCollection(nom, utilisateur, maintenant);
      this.nom.set('');
      this.nouvelle.set({
        jeton: creee.jeton,
        nom,
        lien: creee.lien,
        expiration: texteExpireDans(expirationInvitation(maintenant), maintenant),
      });
      void this.charger();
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
    try {
      await this.navigateur?.share(donneesPartage(ligne.nom, ligne.lien));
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
      await this.charger();
    } catch (erreur) {
      this.erreurRevocation.set(messageErreur(erreur));
    } finally {
      this.revocation.set(false);
    }
  }

  protected async charger(): Promise<void> {
    const uid = this.auth.utilisateur()?.uid;
    if (!uid) return;
    this.erreurListe.set(null);
    try {
      const maintenant = new Date();
      const toutes = await this.invitations.mesInvitations(uid);
      this.enAttente.set(
        invitationsCollectionEnAttente(toutes, maintenant).map((i) => this.ligne(i, maintenant)),
      );
    } catch (erreur) {
      this.erreurListe.set(messageErreur(erreur));
    }
  }

  private ligne(invitation: Invitation, maintenant: Date): LigneInvitation {
    return {
      jeton: invitation.jeton,
      nom: invitation.collectionName,
      lien: this.invitations.lien(invitation.jeton),
      expiration: texteExpireDans(invitation.expiresAt, maintenant),
    };
  }
}
