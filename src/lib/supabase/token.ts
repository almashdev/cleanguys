import { serverFetch } from '@/lib/supabase/auth-fetch'
import { signInService } from '@/lib/supabase/service'
import { createClient } from '@supabase/supabase-js'
import { verifiedEmail } from '@/lib/identity'

/** A client that keeps no session of its own, for the phone app's requests (they carry the person's token). Null: sign-in is off. */
export const tokenClient = () => {
  const s = signInService()
  return s ? createClient(s.url, s.key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: serverFetch } }) : null
}
/** The verified email behind a client's app token, asked of the sign-in service each time; null when it is not good. */
export async function clientOf(token: string): Promise<string | null> {
  const s = tokenClient(); if (!s) return null
  const { data } = await s.auth.getUser(token)
  return verifiedEmail(data.user)
}
/** A session as the app keeps it. */
export const appTokens = (s: { access_token: string; refresh_token: string; expires_in: number }) => ({ token: s.access_token, refresh_token: s.refresh_token, expires_in: s.expires_in })
