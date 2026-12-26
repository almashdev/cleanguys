import { serverFetch } from '@/lib/supabase/auth-fetch'
import { SESSION_COOKIE } from '@/lib/supabase/cookie'
import { signInService } from '@/lib/supabase/service'
import { createServerClient } from '@supabase/ssr'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'

const service = () => {
  const s = signInService()
  if (!s) throw new Error('The sign-in service is not set up on this server')
  return s
}

export async function createClient() {
  const cookieStore = await cookies(), { url, key } = service()
  return createServerClient(url, key, {
    global: { fetch: serverFetch },
    cookieOptions: SESSION_COOKIE,
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          )
        } catch {
          // Called from Server Component: middleware handles session refresh
        }
      },
    },
  })
}

export function createServiceClient() {
  return createSupabaseClient(service().url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { global: { fetch: serverFetch } })
}
