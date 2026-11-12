// @ts-check
import { builtinModules } from 'node:module';
import js from '@eslint/js';
import angular from 'angular-eslint';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const nodeBuiltins = [...builtinModules, ...builtinModules.map((m) => `node:${m}`)];

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/.angular/**',
      'prototypes/**',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Script e configurazioni che girano in Node.
    files: ['**/*.{js,mjs}', '**/scripts/**', '*.config.ts', 'e2e/**', 'packages/*/test/**'],
    languageOptions: { globals: globals.node },
  },

  // Confini tra i pacchetti (ADR-010 D2).
  {
    files: ['packages/protocol/src/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'Program > :matches(VariableDeclaration, FunctionDeclaration, ClassDeclaration, ExpressionStatement, TSEnumDeclaration), ExportNamedDeclaration > :matches(VariableDeclaration, FunctionDeclaration, ClassDeclaration, TSEnumDeclaration)',
          message: '@visualspec/protocol contiene solo tipi (ADR-010 D2).',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['*'], message: '@visualspec/protocol non importa nulla (ADR-010 D2).' },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/core/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: nodeBuiltins.map((name) => ({
            name,
            message: 'Il nucleo non usa le API di Node (ADR-010 D2).',
          })),
          patterns: [
            {
              group: ['visualspec', '@visualspec/server', '@visualspec/client'],
              message: 'Il nucleo dipende solo da @visualspec/protocol (ADR-010 D2).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/server/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@visualspec/client'], message: 'Il server non usa il client (ADR-010 D2).' },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/client/**/*.ts'],
    extends: [...angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@visualspec/core', 'visualspec'],
              message: 'Il client non legge markdown e non usa il nucleo (ADR-006 D1, ADR-010 D2).',
            },
          ],
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'app', style: 'kebab-case' },
      ],
    },
  },
  {
    // I componenti di Spartan copiati nel progetto (ADR-011 D4): prefisso `hlm` e input con alias `class` e
    // `aria-label`, come nell'originale.
    files: ['packages/client/src/ui/**/*.ts'],
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'hlm', style: 'kebab-case' },
      ],
      '@angular-eslint/no-input-rename': 'off',
    },
  },
  {
    files: ['packages/client/**/*.html'],
    extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility],
  },
);
