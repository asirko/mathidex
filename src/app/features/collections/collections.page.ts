import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { URL_ADMIN } from '../../core/admin.guard';
import { AdminService } from '../../core/admin.service';
import { URL_CONNEXION, urlDeRetour } from '../../core/auth.guards';
import { AuthService } from '../../core/auth.service';
import { URL_COLLECTIONS } from '../../core/collection-active.guard';
import { CollectionActiveService } from '../../core/collection-active.service';
import { LIBELLES_ROLE } from '../../data/collections/collections.models';

/**
 * Choix de la collection (E4-06, ADR 0017), hors coquille : à la connexion quand on est
 * membre de plusieurs collections sans en posséder une, ou depuis l'en-tête pour en changer.
 * Affiche aussi « Aucune collection pour l'instant » et les erreurs de chargement. Le style
 * est global : layout `l-choix`, modules `panneau`, `choix` et `bouton` (ADR 0015).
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
  protected readonly collections = inject(CollectionActiveService);
  protected readonly admin = inject(AdminService);
  protected readonly urlAdmin = URL_ADMIN;

  /** Paramètre `?retour=` : la page à rouvrir une fois la collection choisie. */
  readonly retour = input<string>();

  protected readonly libellesRole = LIBELLES_ROLE;
  protected readonly enCours = signal(false);

  ngOnInit(): void {
    // Super-admin : lien vers l'administration, même sans collection (E4-10).
    void this.admin.verifier();
    // Liste à jour (collection ajoutée dans la console) ; sinon premier chargement.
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

  protected async seDeconnecter(): Promise<void> {
    this.collections.oublier();
    await this.auth.seDeconnecter(URL_CONNEXION);
    await this.router.navigateByUrl(URL_CONNEXION);
  }
}
