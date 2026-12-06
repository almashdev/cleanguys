import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
// Unit tests: src/**/*.test.ts only (the installed kit runs its own tests in the almash repo).
export default defineConfig({
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
  resolve: {
    alias: [
      { find: /^@almash\/ledger$/, replacement: at('./packages/ledger/src/index.ts') },
      { find: /^@almash\/ledger\/pdf$/, replacement: at('./packages/ledger/src/pdf.ts') },
      { find: /^@\//, replacement: at('./src') + '/' },
      { find: 'server-only', replacement: at('./tests/unit/server-only.ts') }
    ]
  }
});
