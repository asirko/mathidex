import { defineConfig } from 'vitest/config';

// Tests des fonctions pures des scripts Node (`scripts/`), hors build Angular.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['scripts/**/*.spec.mjs'],
  },
});
