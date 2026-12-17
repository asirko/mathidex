import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'ocr-test',
    title: 'Test OCR — Mathidex',
    loadComponent: () => import('./features/ocr-test/ocr-test.page').then((m) => m.OcrTestPage),
  },
  { path: '', pathMatch: 'full', redirectTo: 'ocr-test' },
  { path: '**', redirectTo: 'ocr-test' },
];
