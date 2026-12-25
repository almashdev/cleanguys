import { rt } from '@/lib/runtime-env'
import { serverFetch } from '@/lib/supabase/auth-fetch'
import { createServerClient } from '@supabase/ssr'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'

export async function createClient() {
  const cookieStore = await cookies()
  return createServerClient(
    rt('NEXT_PUBLIC_SUPABASE_URL')!,
    rt('NEXT_PUBLIC_SUPABASE_ANON_KEY')!,
    {
      global: { fetch: serverFetch },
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
    }
  )
}

export function createServiceClient() {
  return createSupabaseClient(
    rt('NEXT_PUBLIC_SUPABASE_URL')!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { global: { fetch: serverFetch } }
  )
}
