import { Routes } from '@angular/router';

import { connecteEnProductionGuard, connecteGuard, deconnecteGuard } from './core/auth.guards';
import { collectionActiveGuard, modificationGuard } from './core/collection-active.guard';
import { Shell } from './layout/shell/shell';

export const routes: Routes = [
  // Connexion, hors coquille. Un utilisateur déjà connecté repart vers sa page.
  {
    path: 'connexion',
    title: 'Connexion — Mathidex',
    canActivate: [deconnecteGuard],
    loadComponent: () => import('./features/connexion/connexion.page').then((m) => m.ConnexionPage),
  },
  // Choix de la collection (E4-06), hors coquille : réservé aux utilisateurs connectés.
  {
    path: 'collections',
    title: 'Choisir une collection — Mathidex',
    canActivate: [connecteGuard],
    loadComponent: () =>
      import('./features/collections/collections.page').then((m) => m.CollectionsPage),
  },
  // Scan plein écran, hors coquille (E7-01) : réservé à qui peut modifier la collection.
  {
    path: 'scanner',
    title: 'Scanner — Mathidex',
    canActivate: [connecteGuard, modificationGuard],
    loadComponent: () => import('./features/scan/ecran/scan.page').then((m) => m.ScanPage),
  },
  {
    path: '',
    component: Shell,
    canActivate: [connecteGuard],
    // Une collection doit être ouverte, sinon direction /collections.
    canActivateChild: [collectionActiveGuard],
    children: [
      {
        path: 'collection',
        title: 'Mathidex',
        loadComponent: () => import('./features/a-venir/a-venir.page').then((m) => m.AVenirPage),
        data: { message: 'Ta collection, ce qu\'elle vaut et tes plus belles cartes.' },
      },
      {
        path: 'series',
        title: 'Séries — Mathidex',
        loadComponent: () => import('./features/a-venir/a-venir.page').then((m) => m.AVenirPage),
        data: { titre: 'Séries', message: 'Les séries à compléter et les cartes qui te manquent.' },
      },
      { path: '', pathMatch: 'full', redirectTo: 'collection' },
    ],
  },
  // Pages de mise au point, en plein écran hors de la coquille : libres en développement,
  // réservées aux utilisateurs connectés en production.
  {
    path: 'ocr-test',
    title: 'Test OCR — Mathidex',
    canActivate: [connecteEnProductionGuard],
    loadComponent: () => import('./features/ocr-test/ocr-test.page').then((m) => m.OcrTestPage),
  },
  {
    path: 'ocr-bench',
    title: 'Banc d\'essai OCR — Mathidex',
    canActivate: [connecteEnProductionGuard],
    loadComponent: () => import('./features/ocr-bench/ocr-bench.page').then((m) => m.OcrBenchPage),
  },
  {
    path: 'recherche',
    title: 'Chercher une carte — Mathidex',
    canActivate: [connecteEnProductionGuard],
    loadComponent: () => import('./features/recherche/recherche.page').then((m) => m.RecherchePage),
  },
  { path: '**', redirectTo: 'collection' },
];
