import { defineConfig } from 'vitest/config';

// Banc de volumétrie (perf/) : à la demande, jamais dans `npm test` ni en CI.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['perf/**/*.perf.ts'],
  },
});
