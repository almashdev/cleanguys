import { serverFetch } from '@/lib/supabase/auth-fetch'
import { signInService } from '@/lib/supabase/service'
import { createClient } from '@supabase/supabase-js'

/** A client that keeps no session of its own, for the phone app's requests (they carry the person's token). Null: sign-in is off. */
export const tokenClient = () => {
  const s = signInService()
  return s ? createClient(s.url, s.key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: serverFetch } }) : null
}
/** A session as the app keeps it. */
export const appTokens = (s: { access_token: string; refresh_token: string; expires_in: number }) => ({ token: s.access_token, refresh_token: s.refresh_token, expires_in: s.expires_in })
