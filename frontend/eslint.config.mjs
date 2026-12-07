import js from '@eslint/js';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import backgroundNeedsTextColor from './eslint-rules/background-needs-text-color.mjs';
import textToneNeedsContrast from './eslint-rules/text-tone-needs-contrast.mjs';
import noLooseChrome from './eslint-rules/no-loose-chrome.mjs';

// Pragmatic flat config after the Vite migration: focus on errors that really
// break at runtime (undefined variables, broken hooks rules; imports that do
// not exist are caught by the build). Style rules deliberately off - the legacy
// code base would otherwise drown in thousands of warnings.
export default tseslint.config(
  { ignores: ['build/**', 'node_modules/**', 'public/**', 'scripts/**', '*.config.js', 'monaco*', 'src/**/*.test.js', '**/._*'] },
  {
    files: ['src/**/*.{js,jsx}'],
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, process: 'readonly' }
    }
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [...tseslint.configs.recommended],
    rules: {
      // Legacy code base: any/unused are cleanup topics, not errors
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/ban-ts-comment': 'off'
    }
  },
  {
    files: ['src/**/*.{js,jsx,ts,tsx}'],
    plugins: { react, 'react-hooks': reactHooks },
    settings: { react: { version: 'detect' } },
    rules: {
      // The rules that point at real bugs:
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'off', // legacy: too many old cases, deliberately off
      'react/jsx-no-undef': 'error',
      'react/jsx-key': 'warn',
      'no-unused-vars': 'off',
      'no-empty': 'off',
      'no-prototype-builtins': 'off',
      'no-useless-escape': 'off',
      'no-case-declarations': 'off',
      'no-control-regex': 'off',
      'no-useless-assignment': 'off',
      'no-shadow-restricted-names': 'off', // the lucide icon "Infinity" as an import
      'no-extra-boolean-cast': 'off',
      'prefer-const': 'off',
      'preserve-caught-error': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
      '@typescript-eslint/no-require-imports': 'off',
      // One design (docs/design.md): the old primitives are gone; these names may not come back from the ui folder.
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['**/ui', '**/ui/index', '**/components/ui'],
          importNames: ['Table', 'TBody', 'THead', 'TH', 'TD', 'TR', 'RowTitle', 'Status', 'Code', 'Toolbar', 'Field',
            'Input', 'EmptyState', 'Panel', 'Button', 'Dialog'],
          message: 'Use the Foundry building blocks (CxTableCard, CxBadge, CxButton, CxDialog, CxField, CxEmpty, CxCard).'
        }, {
          group: ['**/ui/Table', '**/ui/Status', '**/ui/Field', '**/ui/Button', '**/ui/Dialog'],
          message: 'Removed; use the Foundry building blocks from components/ui.'
        }]
      }]
    }
  },
  {
    /*
     * The two readability rules: `background-needs-text-color` guards surfaces coloured in code everywhere,
     * `text-tone-needs-contrast` checks that Tailwind text tones survive on white. Neither needs the dark-mode mapping
     * of index.css (see the notes in the rules).
     */
    files: ['src/**/*.{js,jsx,ts,tsx}'],
    ignores: ['src/**/__tests__/**', 'src/**/*.test.*'],
    plugins: {
      house: {
        rules: {
          'background-needs-text-color': backgroundNeedsTextColor,
          'text-tone-needs-contrast': textToneNeedsContrast,
          'no-loose-chrome': noLooseChrome
        }
      }
    },
    rules: {
      'house/background-needs-text-color': 'error',
      'house/text-tone-needs-contrast': 'error',
      'house/no-loose-chrome': 'error'
    }
  }
);
