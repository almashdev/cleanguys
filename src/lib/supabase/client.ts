import { createBrowserClient as createSupabaseBrowserClient } from '@supabase/ssr'
import { publicClientEnv } from '@/lib/public-client'

// The address and the public key come from the page at run time (src/lib/public-client.ts), not from the build.
export function createBrowserClient() {
  const p = publicClientEnv()
  return createSupabaseBrowserClient(p.supabaseUrl, p.supabaseAnon)
}
