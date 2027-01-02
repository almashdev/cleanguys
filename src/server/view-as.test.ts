import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sha256 } from '@almash/kit/auth';
import { covered, phoneText } from '@/lib/phone';

// While the cookie of a look is there, the website's own sign-ins are never read: not the Admin's client account, not another company's.
const h = vi.hoisted(() => ({ jar: {} as Record<string, string>, view: null as null | Record<string, unknown>, getUser: vi.fn() }));
vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), cache: (f: unknown) => f }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (k: string) => (h.jar[k] ? { value: h.jar[k] } : undefined), set: vi.fn(), delete: vi.fn() }) }));
vi.mock('@/lib/env', () => ({ env: { secureCookies: false } }));
vi.mock('@/lib/db', () => ({ server: async (n: string) => (n === 'view_as_state' ? h.view : null) }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: h.getUser } }), createServiceClient: vi.fn() }));
vi.mock('@/lib/supabase/service', () => ({ signInService: () => ({ url: 'https://x.test', key: 'k' }) }));
vi.mock('@/integrations/esign', () => ({ documents: () => { throw new Error('nothing is stored while somebody looks'); }, PRIVATE_BUCKET: 'p' }));
import { clientUser } from './client';
import { crewOf } from './legacy-portal';
import { storeFile, subSession } from './sub';

const KEY = 'k'.repeat(43), WHO = `view:${sha256(KEY)}`;
beforeEach(() => { h.jar = { cg_sub: 's'.repeat(43) }; h.view = null; h.getUser.mockReset(); h.getUser.mockResolvedValue({ data: { user: null } }); });
describe('a look at an account on the website', () => {
  it('a client is the key, with the address only to show', async () => {
    h.jar.cg_view = KEY; h.view = { kind: 'client', id: 'c1', name: 'Test', ends_at: '', email: 'c@example.test' };
    expect(await clientUser()).toEqual({ id: 'c1', email: WHO, shown: 'c@example.test' });
    expect(await subSession()).toBeNull(); expect(await crewOf()).toBeNull(); expect(h.getUser).not.toHaveBeenCalled();
  });
  it('a company is the key, never the Admin\'s own company sign-in', async () => {
    h.jar.cg_view = KEY; h.view = { kind: 'crew', id: 'f1', name: 'Test', ends_at: '', email: 'f@example.test' };
    expect(await subSession()).toBe(WHO); expect(await clientUser()).toBeNull();
  });
  it('an ended look is nobody, until it is closed', async () => { h.jar.cg_view = KEY; expect(await subSession()).toBeNull(); expect(await clientUser()).toBeNull(); });
  it('no file is stored', async () => {
    h.jar.cg_view = KEY; h.view = { kind: 'crew', id: 'f1', name: 'Test', ends_at: '', email: null };
    expect(await storeFile(new File(['x'], 'a.png'), 'p', 'photo')).toMatchObject({ ok: false, message: expect.stringContaining('Nothing can be changed') });
  });
  it('without one the sign-ins are read as before', async () => { expect(await subSession()).toBe(sha256('s'.repeat(43))); });
});
it('a covered number is shown as it is and never made into another', () => {
  expect(phoneText('••• ••• 0177')).toBe('••• ••• 0177'); expect(covered('••• ••• 0177')).toBe(true); expect(covered('+14165550177')).toBe(false); expect(covered(null)).toBe(false);
});
