import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
// Unit tests: src/**/*.test.ts only (the vendored kit runs its own tests in the platform repo).
export default defineConfig({
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
  resolve: {
    alias: [
      { find: /^@almash\/kit\/track\/emit$/, replacement: at('./packages/kit/src/track/emit.ts') },
      { find: /^@almash\/kit\/([a-z-]+)$/, replacement: at('./packages/kit/src') + '/$1/index.ts' },
      { find: /^@almash\/ledger$/, replacement: at('./packages/ledger/src/index.ts') },
      { find: /^@almash\/ledger\/pdf$/, replacement: at('./packages/ledger/src/pdf.ts') },
      { find: /^@\//, replacement: at('./src') + '/' },
      { find: 'server-only', replacement: at('./tests/unit/server-only.ts') }
    ]
  }
});
