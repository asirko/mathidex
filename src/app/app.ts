import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { AppUpdateService } from './core/app-update.service';
import { NouveautesService } from './core/nouveautes/nouveautes.service';
import { Annonces } from './layout/annonces/annonces';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Annonces],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  constructor() {
    inject(NouveautesService).start();
    inject(AppUpdateService).start();
  }
}
