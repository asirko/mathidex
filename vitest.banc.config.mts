import { defineConfig } from 'vitest/config';

// Bancs de mesure (`npm run banc:tresor`) : fonctions pures de l'app, hors build Angular.
// Ils affichent des durées et ne vérifient rien : le chronomètre varie d'une machine à l'autre.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.banc.ts'],
    testTimeout: 300_000,
  },
});
