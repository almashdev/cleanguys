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
      'no-restricted-imports': ['error', { paths: [{ name: 'postgres', message: 'Only src/lib/db/index.ts talks to the database driver.' }] }],
      '@typescript-eslint/no-explicit-any': 'off',
      'react/no-unescaped-entities': 'off'
    }
  },
  { files: ['src/lib/db/index.ts', 'scripts/**'], rules: { 'no-restricted-imports': 'off' } },
  // The existing portal screens (kept as they were; they are rewritten on the door in R2 and R3): unused names there
  // are not worth churning now.
  { files: ['src/components/{admin,customer,fleet}/**', 'src/hooks/**', 'src/app/admin/{customers,jobs,quotes,invoices,fleets,services,financials}/**', 'src/app/fleet/**', 'src/app/account/**', 'src/app/api/{admin,fleet,customer,checkout,webhooks}/**'],
    rules: { '@typescript-eslint/no-unused-vars': 'off', '@next/next/no-location-assign-relative-destination': 'off' } },
  globalIgnores(['.next/**', 'node_modules/**', 'packages/**', 'next-env.d.ts', 'src/components/ui/**', 'test-results/**', 'playwright-report/**'])
]);
