// REQ "Admin sign-in cannot be forged" (docs/owner/requirements.md, Nov 28).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createServerClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getAdminUser } from './admin.ts'

const root = new URL('..', import.meta.url).pathname

/** A real Supabase server client that sees only the cookies given. */
function clientWithCookies(cookies: { name: string; value: string }[]) {
  return createServerClient('http://127.0.0.1:59999', 'test-anon-key', {
    cookies: { getAll: () => cookies, setAll: () => {} },
  }) as unknown as SupabaseClient
}

/** A stand-in client: a signed-in user and the admin_users rows it can see. */
function fakeDb(user: { id: string; email?: string } | null, adminIds: string[]) {
  return {
    auth: { getUser: async () => ({ data: { user }, error: null }) },
    from: () => ({
      select: () => ({
        eq: (_col: string, value: string) => ({
          maybeSingle: async () => ({ data: adminIds.includes(value) ? { user_id: value } : null, error: null }),
        }),
      }),
    }),
  } as unknown as SupabaseClient
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? files(p) : [p]
  })
}

test('a forged admin_auth cookie gets no Admin access', async () => {
  assert.equal(await getAdminUser(clientWithCookies([{ name: 'admin_auth', value: '1' }])), null)
})

test('a forged Supabase session cookie gets no Admin access', async () => {
  const fake = 'base64-' + Buffer.from(JSON.stringify({
    access_token: 'not.a.jwt', refresh_token: 'x', token_type: 'bearer', expires_at: 4102444800,
    user: { id: '00000000-0000-0000-0000-0000000000a1' },
  })).toString('base64url')
  assert.equal(await getAdminUser(clientWithCookies([{ name: 'sb-127-auth-token', value: fake }])), null)
})

test('no signed-in user is not an Admin', async () => {
  assert.equal(await getAdminUser(fakeDb(null, ['u1'])), null)
})

test('a signed-in user who is not in admin_users is refused', async () => {
  assert.equal(await getAdminUser(fakeDb({ id: 'u1' }, ['u2'])), null)
})

test('a signed-in user in admin_users is an Admin', async () => {
  assert.equal((await getAdminUser(fakeDb({ id: 'u1', email: 'a@example.test' }, ['u1'])))?.id, 'u1')
})

test('no code reads or sets the old admin_auth cookie', () => {
  const src = [...files(join(root, 'app')), ...files(join(root, 'lib')), ...files(join(root, 'components')), join(root, 'middleware.ts')]
    .filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('admin.test.ts'))
  for (const f of src) assert.ok(!readFileSync(f, 'utf8').includes('admin_auth'), f)
})

test('every Admin route handler checks requireAdmin before anything else', () => {
  const routes = files(join(root, 'app/api/admin')).filter((f) => f.endsWith('route.ts'))
  assert.ok(routes.length >= 9)
  for (const f of routes) {
    const handlers = readFileSync(f, 'utf8').split('export async function ').slice(1)
    assert.ok(handlers.length > 0, f)
    for (const h of handlers) {
      const body = h.slice(h.indexOf('{', h.indexOf(')')) + 1)
      assert.match(body, /^\s*(const \{ id \} = await params\s*)?const auth = await requireAdmin\(\)\s*if \(!auth\.ok\) return auth\.response/, `${f}: ${h.slice(0, 20)}`)
    }
  }
})

test('Admin pages read with the signed-in user client, not the service role', () => {
  for (const f of files(join(root, 'app/admin')).filter((f) => f.endsWith('.tsx'))) {
    assert.ok(!readFileSync(f, 'utf8').includes('createServiceClient'), f)
  }
})
