import { Routes } from '@angular/router';

import { adminEnProductionGuard, adminGuard } from './core/admin.guard';
import {
  connecteEnProductionGuard,
  connecteGuard,
  deconnecteGuard,
  invitationGuard,
} from './core/auth.guards';
import {
  collectionActiveGuard,
  modificationGuard,
  proprietaireGuard,
} from './core/collection-active.guard';
import { Shell } from './layout/shell/shell';

export const routes: Routes = [
  // Connexion, hors coquille. Un utilisateur déjà connecté repart vers sa page.
  {
    path: 'connexion',
    title: 'Connexion — Mathidex',
    canActivate: [deconnecteGuard],
    loadComponent: () => import('./features/connexion/connexion.page').then((m) => m.ConnexionPage),
  },
  // « Mes collections » (E4-06, ADR 0045), hors coquille : réservé aux utilisateurs connectés.
  {
    path: 'collections',
    title: 'Mes collections — Mathidex',
    canActivate: [connecteGuard],
    loadComponent: () =>
      import('./features/collections/collections.page').then((m) => m.CollectionsPage),
  },
  // Invitation par lien (E4-09, ADR 0024), hors coquille : ouverte sans session et à un
  // compte hors liste blanche, qui doit pouvoir accepter.
  {
    path: 'invitation/:jeton',
    title: 'Invitation — Mathidex',
    canActivate: [invitationGuard],
    loadComponent: () =>
      import('./features/invitation/invitation.page').then((m) => m.InvitationPage),
  },
  // Administration (E4-10, ADR 0024), hors coquille : réservée au super-admin.
  {
    path: 'admin',
    title: 'Administration — Mathidex',
    canActivate: [connecteGuard, adminGuard],
    loadComponent: () => import('./features/admin/admin.page').then((m) => m.AdminPage),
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
        title: 'Mes cartes — Mathidex',
        loadComponent: () =>
          import('./features/collection/collection.page').then((m) => m.CollectionPage),
        data: { titre: 'Mes cartes' },
      },
      // Fiche d'une carte (E6-05) : le titre de l'en-tête devient le nom de la carte.
      {
        path: 'collection/:id',
        title: 'Ma carte — Mathidex',
        loadComponent: () =>
          import('./features/collection/fiche/fiche-carte.page').then((m) => m.FicheCartePage),
        data: { titre: 'Ma carte', retour: '/collection' },
      },
      {
        path: 'series',
        title: 'Séries — Mathidex',
        loadComponent: () => import('./features/series/series.page').then((m) => m.SeriesPage),
        data: { titre: 'Séries' },
      },
      {
        path: 'series/:id',
        title: 'Série — Mathidex',
        loadComponent: () => import('./features/series/serie.page').then((m) => m.SeriePage),
        data: { titre: 'Séries' },
      },
      // Pokédex (E12, ADR 0051) : le titre de l'en-tête devient le nom du Pokémon ouvert.
      {
        path: 'pokedex',
        title: 'Pokédex — Mathidex',
        loadComponent: () => import('./features/pokedex/pokedex.page').then((m) => m.PokedexPage),
        data: { titre: 'Pokédex' },
      },
      {
        path: 'pokedex/:numero',
        title: 'Pokédex — Mathidex',
        loadComponent: () => import('./features/pokedex/pokemon.page').then((m) => m.PokemonPage),
        data: { titre: 'Pokédex', retour: '/pokedex' },
      },
      // Trésor (E9-03, ADR 0047) : valeur et statistiques de prix de la collection active.
      {
        path: 'tresor',
        title: 'Trésor — Mathidex',
        loadComponent: () => import('./features/tresor/tresor.page').then((m) => m.TresorPage),
        data: { titre: 'Trésor' },
      },
      {
        path: 'tresor/top-10',
        title: 'Top 10 — Mathidex',
        loadComponent: () => import('./features/tresor/top-10.page').then((m) => m.Top10Page),
        data: { titre: 'Top 10', retour: '/tresor' },
      },
      // Membres de la collection active (E4-11, ADR 0024) : réservée à son propriétaire.
      {
        path: 'membres',
        title: 'Membres — Mathidex',
        canActivate: [proprietaireGuard],
        loadComponent: () => import('./features/membres/membres.page').then((m) => m.MembresPage),
        data: { titre: 'Membres', retour: '/collection' },
      },
      { path: '', pathMatch: 'full', redirectTo: 'collection' },
    ],
  },
  // Pages de mise au point, en plein écran hors de la coquille : libres en développement,
  // réservées au super-admin en production (ADR 0033).
  {
    path: 'ocr-test',
    title: 'Test OCR — Mathidex',
    canActivate: [adminEnProductionGuard],
    loadComponent: () => import('./features/ocr-test/ocr-test.page').then((m) => m.OcrTestPage),
  },
  {
    path: 'ocr-bench',
    title: "Banc d'essai OCR — Mathidex",
    canActivate: [adminEnProductionGuard],
    loadComponent: () => import('./features/ocr-bench/ocr-bench.page').then((m) => m.OcrBenchPage),
  },
  {
    path: 'banc-tresor',
    title: 'Banc du Trésor — Mathidex',
    canActivate: [adminEnProductionGuard],
    loadComponent: () =>
      import('./features/tresor/banc/banc-tresor.page').then((m) => m.BancTresorPage),
  },
  {
    path: 'recherche',
    title: 'Chercher une carte — Mathidex',
    canActivate: [connecteEnProductionGuard],
    loadComponent: () => import('./features/recherche/recherche.page').then((m) => m.RecherchePage),
  },
  { path: '**', redirectTo: 'collection' },
];
