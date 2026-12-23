// @ts-check
const eslint = require('@eslint/js');
const { defineConfig } = require('eslint/config');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');

module.exports = defineConfig([
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommended,
      tseslint.configs.stylistic,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'app',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'app',
          style: 'kebab-case',
        },
      ],
    },
  },
  // Firebase chargé à la demande (ADR 0026) : Firebase ne s'importe que dans les
  // adaptateurs `*.firebase.ts` et les providers, importés par `import()`. Ailleurs, seuls
  // les types (`import type`) : un import de valeur remettrait Firebase dans le bundle
  // initial, et `inject(Auth | Firestore)` hors de l'injecteur Firebase échouerait.
  {
    files: ['src/app/**/*.ts'],
    ignores: ['src/app/**/*.firebase.ts', 'src/app/core/firebase/firebase.providers.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              // Paquets seulement : `./firebase/firebase.service` reste permis.
              regex: '^(@angular/fire|firebase)(/.*)?$',
              allowTypeImports: true,
              message:
                'Firebase est chargé à la demande (ADR 0026) : passer par un adaptateur ' +
                '`*.firebase.ts` et FirebaseService ; ici, seulement `import type`.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {},
  },
]);
