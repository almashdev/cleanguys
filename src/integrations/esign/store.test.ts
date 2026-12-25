import { afterEach, describe, expect, it, vi } from 'vitest';
const e = vi.hoisted(() => ({ appEnv: 'production', slug: 'cleanguys' }));
vi.mock('@/lib/env', () => ({ env: e }));
vi.mock('@/lib/db', () => ({ server: vi.fn() }));
vi.mock('@/lib/runtime-env', () => ({ rt: (k: string) => process.env[k] }));
const { documents } = await import('./index');
const KEY = 'sub-docs/2026/12/a.pdf', forget = () => { delete (globalThis as { __cgDocs?: unknown }).__cgDocs; };
afterEach(() => { forget(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); e.appEnv = 'production'; });

describe('where private files are kept', () => {
  it('the live site keeps them on its own storage on the server, whatever the public address is', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k'); vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    const f = vi.fn(async () => new Response('{}')); vi.stubGlobal('fetch', f); forget();
    await documents().put(KEY, new Uint8Array([1]), 'application/pdf');
    expect((f.mock.calls as unknown[][])[0]![0]).toBe(`http://cleanguys-storage:5000/object/cleanguys-private/${KEY}`);
  });
  it('the live site without its key refuses a file and never keeps it in memory', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    await expect(documents().put(KEY, new Uint8Array([1]), 'application/pdf')).rejects.toThrow('no key');
    await expect(documents().get(KEY)).rejects.toThrow('no key');
  });
  it('a local run without storage keeps them in memory', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', ''); e.appEnv = 'development';
    await documents().put(KEY, new Uint8Array([1]), 'application/pdf');
    expect((await documents().get(KEY))?.contentType).toBe('application/pdf');
  });
});
