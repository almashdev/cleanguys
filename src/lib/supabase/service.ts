import { rt } from '@/lib/runtime-env'
import { SITE_ORIGIN } from '@/lib/site'

/** The sign-in service and its public key, or null: nobody can sign in (a local or test run). On the platform's server
 *  (ALMASH_BIZ is set by its compose file) both are there without a setting: the service is at this site's own api address, and
 *  `almash db create` writes its key as SUPABASE_ANON_KEY. */
export function signInService(): { url: string; key: string } | null {
  const url = rt('NEXT_PUBLIC_SUPABASE_URL') || (rt('ALMASH_BIZ') ? `https://api.${new URL(SITE_ORIGIN).host}` : '')
  const key = rt('NEXT_PUBLIC_SUPABASE_ANON_KEY') || rt('SUPABASE_ANON_KEY')
  return url && key ? { url: url.replace(/\/$/, ''), key } : null
}
