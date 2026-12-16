import js from '@eslint/js';
import tsparser from '@typescript-eslint/parser';
import { defineConfig, includeIgnoreFile } from 'eslint/config';
import prettier from 'eslint-plugin-prettier';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import globals from 'globals';

const gitignorePath = new URL('.gitignore', import.meta.url).pathname;

export default defineConfig([
  includeIgnoreFile(gitignorePath),

  {
    files: ['**/*.{cjs,js,jsx,mjs}'],

    plugins: {
      prettier,
      'simple-import-sort': simpleImportSort
    },

    extends: [js.configs.recommended],

    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.commonjs,
        ...globals.jest,
        ...globals.node
      }
    },

    rules: {
      'no-console': 'error',
      'prettier/prettier': 'error',
      'simple-import-sort/exports': 'error',
      'simple-import-sort/imports': 'error'
    }
  },

  {
    files: ['**/*.{cts,mts,ts,tsx}'],

    languageOptions: {
      parser: tsparser,
      globals: {
        ...globals.browser,
        ...globals.commonjs,
        ...globals.node
      }
    }
  }
]);
