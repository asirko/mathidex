import { defineConfig } from 'vitest/config';

// Tests des règles Firestore : lancés via `npm run test:rules` (émulateur Firestore requis).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/rules/**/*.spec.ts'],
    testTimeout: 20000,
    hookTimeout: 20000,
    fileParallelism: false,
  },
});
