import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';

import { classerErreurVerification } from '../../core/acces';
import { URL_ACCUEIL } from '../../core/auth.guards';
import { AuthService } from '../../core/auth.service';
import { CollectionActiveService } from '../../core/collection-active.service';
import { ExamenInvitation, InvitationService } from '../../data/invitations/invitation.service';
import { Invitation, InvitationRefusee } from '../../data/invitations/invitations.models';
import { MessageErreur, messageErreurConnexion } from '../connexion/message-erreur';
import {
  MessageInvitation,
  detailRole,
  messageStatut,
  phraseInvitation,
  texteExpiration,
} from './invitation.textes';

/** Ce que montre la page. */
type Vue =
  | { etape: 'attente' }
  | { etape: 'connexion' }
  | { etape: 'examen' }
  | { etape: 'invitation'; invitation: Invitation }
  | { etape: 'dejaMembre'; invitation: Invitation }
  | { etape: 'bloquee'; message: MessageInvitation }
  | { etape: 'erreur'; message: MessageInvitation; reprise: 'examiner' | 'ouvrir' };

const ERREUR_RESEAU: MessageInvitation = {
  titre: "Pas d'Internet",
  detail: 'Vérifie le Wi-Fi, puis réessaie.',
};

const ERREUR_AUTRE: MessageInvitation = {
  titre: "Ça n'a pas marché",
  detail: 'Réessaie dans un moment.',
};

/** Message d'une erreur Firestore ou d'un refus d'invitation. */
function messageErreur(erreur: unknown): MessageInvitation {
  if (erreur instanceof InvitationRefusee && erreur.raison !== 'invalide') {
    return messageStatut(erreur.raison);
  }
  if (erreur instanceof InvitationRefusee) {
    return { titre: 'Invitation impossible', detail: erreur.message };
  }
  return classerErreurVerification(erreur) === 'reseau' ? ERREUR_RESEAU : ERREUR_AUTRE;
}

/**
 * Page d'invitation (E4-09, ADR 0024), hors coquille. Ouverte sans session : on se connecte
 * ici, même avec un compte hors liste blanche. Elle résume l'invitation, l'accepte en un
 * seul lot (`InvitationService`), puis ouvre la collection rejointe. Le style est global :
 * layout `l-choix`, modules `panneau`, `bouton` et `google` (ADR 0015).
 */
@Component({
  selector: 'app-invitation-page',
  templateUrl: './invitation.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InvitationPage {
  private readonly auth = inject(AuthService);
  private readonly invitations = inject(InvitationService);
  private readonly collections = inject(CollectionActiveService);
  private readonly router = inject(Router);

  /** Jeton de l'URL `/invitation/:jeton`. */
  readonly jeton = input.required<string>();

  protected readonly utilisateur = this.auth.utilisateur;
  protected readonly enCours = signal(false);
  protected readonly erreurConnexion = signal<MessageErreur | null>(null);
  private readonly _vue = signal<Vue>({ etape: 'attente' });
  protected readonly vue = this._vue.asReadonly();

  protected readonly phrase = computed(() => {
    const vue = this._vue();
    return 'invitation' in vue ? phraseInvitation(vue.invitation) : '';
  });
  protected readonly detail = computed(() => {
    const vue = this._vue();
    return vue.etape === 'invitation' ? detailRole(vue.invitation) : '';
  });
  protected readonly expiration = computed(() => {
    const vue = this._vue();
    return vue.etape === 'invitation' ? texteExpiration(vue.invitation.expiresAt) : '';
  });
  /** Explication d'une invitation inutilisable ou d'une erreur. */
  protected readonly message = computed(() => {
    const vue = this._vue();
    return vue.etape === 'bloquee' || vue.etape === 'erreur' ? vue.message : null;
  });
  protected readonly messageDejaMembre = messageStatut('dejaMembre');

  /** Examen en cours : un résultat d'un jeton ou d'un utilisateur précédent est ignoré. */
  private generation = 0;
  /** Collection rejointe ou à ouvrir, gardée si son ouverture échoue (« Réessayer »). */
  private collectionAcceptee: string | null = null;

  constructor() {
    // Réglé par `invitationGuard` ; s'il n'a pas tourné (tests), la page le fait elle-même.
    this.auth.garderSessionHorsListe(true);
    inject(DestroyRef).onDestroy(() => this.auth.garderSessionHorsListe(false));

    // Connexion, changement de compte ou de jeton : on (ré)examine l'invitation.
    effect(() => {
      const pret = this.auth.pret();
      const uid = this.auth.utilisateur()?.uid ?? null;
      const jeton = this.jeton();
      untracked(() => {
        if (!pret) return;
        if (uid === null) {
          this.generation++;
          this._vue.set({ etape: 'connexion' });
        } else {
          void this.examiner(jeton);
        }
      });
    });
  }

  protected async seConnecter(): Promise<void> {
    if (this.enCours()) return;
    this.enCours.set(true);
    this.erreurConnexion.set(null);
    try {
      // Compte hors liste blanche : `false`, mais la session reste ouverte sur cette page.
      await this.auth.seConnecter();
    } catch (erreur) {
      // Le contrôle d'accès a échoué (réseau) : sans importance ici si la session est ouverte.
      if (!this.auth.utilisateur()) this.erreurConnexion.set(messageErreurConnexion(erreur));
    } finally {
      this.enCours.set(false);
    }
  }

  protected async changerDeCompte(): Promise<void> {
    this.collections.oublier();
    await this.auth.seDeconnecter();
  }

  protected async accepter(): Promise<void> {
    const utilisateur = this.auth.utilisateur();
    if (this.enCours() || !utilisateur) return;
    this.enCours.set(true);
    let collectionId: string;
    try {
      ({ collectionId } = await this.invitations.accepter(this.jeton(), utilisateur));
    } catch (erreur) {
      this._vue.set({ etape: 'erreur', message: messageErreur(erreur), reprise: 'examiner' });
      this.enCours.set(false);
      return;
    }
    try {
      await this.ouvrirCollection(collectionId);
    } catch (erreur) {
      // Invitation acceptée : seule l'ouverture est à refaire, pas l'examen (déjà utilisée).
      this._vue.set({ etape: 'erreur', message: messageErreur(erreur), reprise: 'ouvrir' });
    } finally {
      this.enCours.set(false);
    }
  }

  /** « Ouvrir la collection » (déjà membre) ou « Réessayer » après l'acceptation. */
  protected async ouvrir(): Promise<void> {
    const vue = this._vue();
    const id = vue.etape === 'dejaMembre' ? vue.invitation.collectionId : this.collectionAcceptee;
    if (this.enCours() || !id) return;
    this.enCours.set(true);
    try {
      await this.ouvrirCollection(id);
    } catch (erreur) {
      this._vue.set({ etape: 'erreur', message: messageErreur(erreur), reprise: 'ouvrir' });
    } finally {
      this.enCours.set(false);
    }
  }

  protected reessayer(): void {
    const vue = this._vue();
    if (vue.etape === 'erreur' && vue.reprise === 'ouvrir') void this.ouvrir();
    else void this.examiner(this.jeton());
  }

  /**
   * Après l'acceptation : l'utilisateur est désormais en liste blanche. On relance le
   * contrôle d'accès, on recharge ses collections et on ouvre celle qu'il vient de
   * rejoindre (ADR 0024), retenue pour les prochaines fois.
   */
  private async ouvrirCollection(collectionId: string): Promise<void> {
    this.collectionAcceptee = collectionId;
    if (!(await this.auth.reverifier())) {
      throw new Error("Accès toujours refusé après l'acceptation.");
    }
    await this.collections.recharger();
    this.collections.choisir(collectionId);
    this.collectionAcceptee = null;
    await this.router.navigateByUrl(URL_ACCUEIL);
  }

  private async examiner(jeton: string): Promise<void> {
    const utilisateur = this.auth.utilisateur();
    if (!utilisateur) return;
    const generation = ++this.generation;
    this._vue.set({ etape: 'examen' });
    let examen: ExamenInvitation;
    try {
      examen = await this.invitations.examiner(jeton, utilisateur);
    } catch (erreur) {
      if (generation === this.generation) {
        this._vue.set({ etape: 'erreur', message: messageErreur(erreur), reprise: 'examiner' });
      }
      return;
    }
    if (generation !== this.generation) return;
    switch (examen.statut) {
      case 'valide':
        this._vue.set({ etape: 'invitation', invitation: examen.invitation });
        break;
      case 'dejaMembre':
        this._vue.set({ etape: 'dejaMembre', invitation: examen.invitation });
        break;
      default:
        this._vue.set({ etape: 'bloquee', message: messageStatut(examen.statut) });
    }
  }
}
