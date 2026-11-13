import { defineConfig, globalIgnores } from 'eslint/config';
import next from 'eslint-config-next/core-web-vitals';
import ts from 'eslint-config-next/typescript';

// Engineering rules with checks (from the CarmaCars eslint rules): the database driver is imported in one module
// only, and server modules never reach the browser.
export default defineConfig([
  ...next,
  ...ts,
  {
    rules: {
      'no-restricted-imports': ['error', { paths: [{ name: 'postgres', message: 'Only src/lib/db.ts talks to the database driver.' }] }],
      '@typescript-eslint/no-explicit-any': 'off',
      'react/no-unescaped-entities': 'off'
    }
  },
  { files: ['src/lib/db.ts', 'scripts/**'], rules: { 'no-restricted-imports': 'off' } },
  globalIgnores(['.next/**', 'node_modules/**', 'packages/**', 'next-env.d.ts', 'src/components/ui/**', 'test-results/**', 'playwright-report/**'])
]);
