// @ts-check
import { builtinModules } from 'node:module';
import js from '@eslint/js';
import angular from 'angular-eslint';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const nodeBuiltins = [...builtinModules, ...builtinModules.map((m) => `node:${m}`)];

/** The core's import rule (ADR-010 D2), with the boundaries of one of its folders (ADR-015 D5). */
function coreImports(...folderPatterns) {
  return [
    'error',
    {
      paths: nodeBuiltins.map((name) => ({
        name,
        message: 'The core does not use Node APIs (ADR-010 D2).',
      })),
      patterns: [
        {
          group: ['@intellitrust-ai/visualspec', '@visualspec/server', '@visualspec/client'],
          message: 'The core depends only on @visualspec/protocol (ADR-010 D2).',
        },
        ...folderPatterns,
      ],
    },
  ];
}

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/.angular/**', 'playwright-report/**', 'test-results/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Scripts and configurations that run in Node.
    files: ['**/*.{js,mjs}', '**/scripts/**', '*.config.ts', 'e2e/**', 'packages/*/test/**'],
    languageOptions: { globals: globals.node },
  },

  // Boundaries between the packages (ADR-010 D2).
  {
    files: ['packages/protocol/src/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'Program > :matches(VariableDeclaration, FunctionDeclaration, ClassDeclaration, ExpressionStatement, TSEnumDeclaration), ExportNamedDeclaration > :matches(VariableDeclaration, FunctionDeclaration, ClassDeclaration, TSEnumDeclaration)',
          message: '@visualspec/protocol holds only types (ADR-010 D2).',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['*'], message: '@visualspec/protocol imports nothing (ADR-010 D2).' },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/core/src/**/*.ts'],
    rules: { 'no-restricted-imports': coreImports() },
  },
  // The boundaries inside the core (ADR-015 D5): the generic part knows no format, and a format knows neither the
  // others nor the pipeline.
  {
    files: ['packages/core/src/model/**/*.ts'],
    rules: {
      'no-restricted-imports': coreImports({
        group: ['../**', './../**'],
        message: 'The model uses only @visualspec/protocol (ADR-015 D5).',
      }),
    },
  },
  {
    files: ['packages/core/src/kit/**/*.ts'],
    rules: {
      'no-restricted-imports': coreImports({
        group: ['**/formats', '**/formats/**', '**/pipeline', '**/pipeline/**'],
        message: 'The reading kit knows neither the formats nor the pipeline (ADR-015 D5).',
      }),
    },
  },
  {
    files: ['packages/core/src/formats/*/**/*.ts'],
    rules: {
      'no-restricted-imports': coreImports({
        // Regular expressions, not globs: an import can name a folder with no path after it (its index), and with
        // globs `..` would also exclude the model and the kit.
        regex: [
          '^\\.\\.(/index)?$', // the list of formats
          '^\\.\\./(?!adapter$|\\.\\.(/|$))', // another format, from formats/<format>/
          '(^|/)formats(/(?!adapter$)|$)', // the list or another format, from higher up
          '^(\\.\\./)+(pipeline|render|layout)(/|$)',
        ].join('|'),
        message:
          'A format uses only the model, the kit and formats/adapter.ts: not the other formats nor the pipeline (ADR-015 D5).',
      }),
    },
  },
  {
    files: ['packages/core/src/formats/*.ts'],
    rules: {
      'no-restricted-imports': coreImports({
        group: ['**/pipeline', '**/pipeline/**'],
        message: 'The format list and interface do not use the pipeline (ADR-015 D5).',
      }),
    },
  },
  {
    files: [
      'packages/core/src/pipeline/**/*.ts',
      'packages/core/src/render/**/*.ts',
      'packages/core/src/layout/**/*.ts',
    ],
    rules: {
      'no-restricted-imports': coreImports({
        group: [
          '**/formats/*',
          '**/formats/*/**',
          '!**/formats/adapter',
          '!**/formats/select',
          '!**/formats/index',
        ],
        message:
          'The generic part reaches a format only through the FormatAdapter interface (ADR-015 D2, D5).',
      }),
    },
  },
  {
    files: ['packages/server/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@visualspec/client'],
              message: 'The server does not use the client (ADR-010 D2).',
            },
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
              group: ['@visualspec/core', '@intellitrust-ai/visualspec'],
              message:
                'The client reads no markdown and does not use the core (ADR-006 D1, ADR-010 D2).',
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
    // The Spartan components copied into the project (ADR-011 D4): `hlm` prefix and inputs aliased `class` and
    // `aria-label`, as in the original.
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
