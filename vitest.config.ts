import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
// Unit tests: src/**/*.test.ts only (the installed kit runs its own tests in the almash repo).
export default defineConfig({
  esbuild: { tsconfigRaw: '{}' },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
  resolve: {
    alias: [
      { find: /^@\//, replacement: at('./src') + '/' },
      { find: 'server-only', replacement: at('./tests/unit/server-only.ts') }
    ]
  }
});
