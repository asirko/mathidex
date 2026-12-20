import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Écran pas encore construit : un panneau d'attente, en attendant sa tâche du backlog. */
@Component({
  selector: 'app-a-venir-page',
  template: `
    <section class="panneau">
      <h2>Bientôt ici</h2>
      <p>{{ message() }}</p>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AVenirPage {
  /** Fourni par `data.message` de la route. */
  readonly message = input.required<string>();
}
