import { rt } from '@/lib/runtime-env'
import { SITE_ORIGIN } from '@/lib/site'
import { signInService } from '@/lib/supabase/service'

/** Where this server asks the sign-in service (REQ-112). On the platform's server (ALMASH_BIZ is set by its compose file) and
 *  with the service at this site's own api address, that is the service's container on the private network: the public name
 *  answers the health check only (infra/site.caddy). Anywhere else the address stays as it is. */
export function privateAuthUrl(url: string, publicUrl = signInService()?.url, biz = rt('ALMASH_BIZ'), site = SITE_ORIGIN): string {
  if (!publicUrl || !biz || !/^[a-z][a-z0-9]{1,20}$/.test(biz)) return url
  const base = publicUrl.replace(/\/$/, '')
  if (base !== `https://api.${new URL(site).host}` || !url.startsWith(`${base}/auth/v1/`)) return url
  return `http://${biz}-auth:9999${url.slice(`${base}/auth/v1`.length)}`
}

/** The fetch of every server-side Supabase client. Only the sign-in calls change their address; data and files do not. */
export const serverFetch: typeof fetch = (input, init) =>
  typeof input === 'string' || input instanceof URL ? fetch(privateAuthUrl(String(input)), init) : fetch(input, init)
