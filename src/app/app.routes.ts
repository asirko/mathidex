import { Routes } from '@angular/router';

import { Shell } from './layout/shell/shell';

export const routes: Routes = [
  {
    path: '',
    component: Shell,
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
  // Pages de mise au point, en plein écran hors de la coquille.
  {
    path: 'ocr-test',
    title: 'Test OCR — Mathidex',
    loadComponent: () => import('./features/ocr-test/ocr-test.page').then((m) => m.OcrTestPage),
  },
  {
    path: 'ocr-bench',
    title: 'Banc d\'essai OCR — Mathidex',
    loadComponent: () => import('./features/ocr-bench/ocr-bench.page').then((m) => m.OcrBenchPage),
  },
  { path: '**', redirectTo: 'collection' },
];
