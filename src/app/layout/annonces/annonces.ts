import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  viewChild,
} from '@angular/core';

import { AppUpdateService } from '../../core/app-update.service';
import { NouveautesService } from '../../core/nouveautes/nouveautes.service';

/**
 * Modales de l'app elle-même (ADR 0037) : nouveautés depuis la dernière visite, et nouvelle
 * version prête à installer. Posées à la racine : elles s'affichent sur tous les écrans.
 */
@Component({
  selector: 'app-annonces',
  templateUrl: './annonces.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Annonces {
  protected readonly nouveautes = inject(NouveautesService);
  private readonly updates = inject(AppUpdateService);

  private readonly dialogueNouveautes =
    viewChild.required<ElementRef<HTMLDialogElement>>('dialogueNouveautes');
  private readonly dialogueMiseAJour = viewChild.required<ElementRef<HTMLDialogElement>>('dialogueMiseAJour');

  constructor() {
    effect(() => {
      const dialogue = this.dialogueNouveautes().nativeElement;
      if (this.nouveautes.textes().length > 0 && !dialogue.open) dialogue.showModal();
    });
    effect(() => {
      const dialogue = this.dialogueMiseAJour().nativeElement;
      if (this.updates.versionPrete() && !dialogue.open) dialogue.showModal();
    });
  }

  protected fermerNouveautes(): void {
    this.dialogueNouveautes().nativeElement.close();
    this.nouveautes.lu();
  }

  protected mettreAJour(): void {
    this.updates.appliquer();
  }
}
