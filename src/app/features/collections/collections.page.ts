import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { classerErreurVerification } from '../../core/acces';
import { URL_ADMIN } from '../../core/admin.guard';
import { AdminService } from '../../core/admin.service';
import { URL_ACCUEIL, URL_CONNEXION, urlDeRetour } from '../../core/auth.guards';
import { AuthService } from '../../core/auth.service';
import { URL_COLLECTIONS } from '../../core/collection-active.guard';
import { CollectionActiveService } from '../../core/collection-active.service';
import {
  CollectionPartagee,
  LIBELLES_ROLE,
  LONGUEUR_MAX_NOM,
  confirmeNom,
  nomCollectionValide,
} from '../../data/collections/collections.models';
import { CollectionsService, NomInvalide } from '../../data/collections/collections.service';
import { InvitationService } from '../../data/invitations/invitation.service';
import { InvitationRefusee, estRefusDesRegles } from '../../data/invitations/invitations.models';

/** Action en cours sur une collection de la liste. */
export type ActionCollection = 'renommer' | 'supprimer' | 'quitter';

/** Message d'erreur affiché sous l'action. */
export function messageErreurCollection(erreur: unknown): string {
  if (erreur instanceof NomInvalide || erreur instanceof InvitationRefusee) return erreur.message;
  if (estRefusDesRegles(erreur)) return "Refusé : tu n'as pas le droit de faire ça.";
  return classerErreurVerification(erreur) === 'reseau'
    ? "Pas d'Internet. Vérifie la connexion, puis réessaie."
    : "Ça n'a pas marché. Réessaie dans un moment.";
}

/**
 * « Mes collections » (E4-06, ADR 0017 et 0045), hors coquille : on y ouvre une collection,
 * on renomme ou supprime la sienne, on quitte celle des autres ; le super-admin y crée la
 * sienne (E4-13). Ouverte à la connexion quand il faut choisir, ou depuis le menu du compte.
 * Style global : layout `l-choix`, modules `panneau`, `choix`, `champ`, `bouton` (ADR 0015).
 */
@Component({
  selector: 'app-collections-page',
  imports: [RouterLink],
  templateUrl: './collections.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CollectionsPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly gestion = inject(CollectionsService);
  private readonly invitations = inject(InvitationService);
  protected readonly collections = inject(CollectionActiveService);
  protected readonly admin = inject(AdminService);
  protected readonly urlAdmin = URL_ADMIN;
  protected readonly accueil = URL_ACCUEIL;
  protected readonly longueurMax = LONGUEUR_MAX_NOM;

  /** Paramètre `?retour=` : la page à rouvrir une fois la collection choisie. */
  readonly retour = input<string>();

  protected readonly libellesRole = LIBELLES_ROLE;
  protected readonly enCours = signal(false);

  /** Action ouverte sous une collection (une seule à la fois). */
  protected readonly action = signal<{ type: ActionCollection; id: string } | null>(null);
  /** Saisie de l'action : nouveau nom, ou nom retapé pour confirmer la suppression. */
  protected readonly saisie = signal('');
  protected readonly ecriture = signal(false);
  protected readonly erreur = signal<string | null>(null);
  protected readonly nomValide = computed(() => nomCollectionValide(this.saisie()) !== null);

  protected readonly nomNouvelle = signal('');
  protected readonly creation = signal(false);
  protected readonly erreurCreation = signal<string | null>(null);
  protected readonly nomNouvelleValide = computed(
    () => nomCollectionValide(this.nomNouvelle()) !== null,
  );

  ngOnInit(): void {
    // Super-admin : lien vers l'administration et création de sa collection (E4-10, E4-13).
    void this.admin.verifier();
    // Liste à jour (collection rejointe ou supprimée ailleurs) ; sinon premier chargement.
    void (this.collections.etat() === 'pret'
      ? this.collections.recharger()
      : this.collections.assurerChargement());
  }

  protected async ouvrir(id: string): Promise<void> {
    if (!this.collections.choisir(id)) return;
    const retour = urlDeRetour(this.retour());
    const chemin = retour.split(/[?#]/)[0];
    await this.router.navigateByUrl(chemin === URL_COLLECTIONS ? urlDeRetour(null) : retour);
  }

  protected async reessayer(): Promise<void> {
    this.enCours.set(true);
    try {
      await this.collections.recharger();
    } finally {
      this.enCours.set(false);
    }
  }

  protected demander(type: ActionCollection, collection: CollectionPartagee): void {
    this.action.set({ type, id: collection.id });
    this.saisie.set(type === 'renommer' ? collection.name : '');
    this.erreur.set(null);
  }

  protected annuler(): void {
    if (this.ecriture()) return;
    this.action.set(null);
    this.erreur.set(null);
  }

  protected saisir(evenement: Event): void {
    this.saisie.set((evenement.target as HTMLInputElement).value);
    this.erreur.set(null);
  }

  protected nomConfirme(collection: CollectionPartagee): boolean {
    return confirmeNom(this.saisie(), collection.name);
  }

  protected renommer(evenement: Event, collection: CollectionPartagee): Promise<void> {
    evenement.preventDefault();
    if (!this.nomValide()) return Promise.resolve();
    return this.ecrire(() => this.gestion.renommer(collection.id, this.saisie()));
  }

  protected supprimer(evenement: Event, collection: CollectionPartagee): Promise<void> {
    evenement.preventDefault();
    const uid = this.auth.utilisateur()?.uid;
    if (!uid || !this.nomConfirme(collection)) return Promise.resolve();
    return this.ecrire(() => this.gestion.supprimer(collection.id, uid));
  }

  protected quitter(collection: CollectionPartagee): Promise<void> {
    const uid = this.auth.utilisateur()?.uid;
    if (!uid) return Promise.resolve();
    return this.ecrire(() => this.gestion.quitter(collection.id, uid));
  }

  protected saisirNouvelle(evenement: Event): void {
    this.nomNouvelle.set((evenement.target as HTMLInputElement).value);
    this.erreurCreation.set(null);
  }

  /** Collection du super-admin (E4-13) : créée, puis ouverte. */
  protected async creerPourMoi(evenement: Event): Promise<void> {
    evenement.preventDefault();
    const moi = this.auth.utilisateur();
    const nom = nomCollectionValide(this.nomNouvelle());
    if (this.creation() || !moi || nom === null) return;
    this.creation.set(true);
    this.erreurCreation.set(null);
    try {
      const { collectionId } = await this.invitations.creerCollectionPourMoi(nom, moi);
      this.nomNouvelle.set('');
      await this.collections.recharger();
      if (this.collections.choisir(collectionId)) await this.router.navigateByUrl(URL_ACCUEIL);
    } catch (erreur) {
      this.erreurCreation.set(messageErreurCollection(erreur));
    } finally {
      this.creation.set(false);
    }
  }

  protected async seDeconnecter(): Promise<void> {
    this.collections.oublier();
    await this.auth.seDeconnecter(URL_CONNEXION);
    await this.router.navigateByUrl(URL_CONNEXION);
  }

  /** Écrit, puis relit la liste : nom à jour, collection supprimée ou quittée retirée. */
  private async ecrire(operation: () => Promise<unknown>): Promise<void> {
    if (this.ecriture()) return;
    this.ecriture.set(true);
    this.erreur.set(null);
    try {
      await operation();
      this.action.set(null);
      await this.collections.recharger();
    } catch (erreur) {
      this.erreur.set(messageErreurCollection(erreur));
    } finally {
      this.ecriture.set(false);
    }
  }
}
