import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest'
import { APP_ID, APP_PATHS, androidData, appleAssociation, assetLinks } from '@/features/mobile/app-links'
import { MOBILE_ROUTES } from '@/features/mobile/contract'
import { MODULE_ROUTES } from '@/features/mobile/slices'
import { ATTEST_PATHS } from '../../../apps/cleanguys-native/src/api'

const APP = 'apps/cleanguys-native';

test('the Apple file needs a real ten character Team ID and names the app', () => {
  expect(appleAssociation(undefined)).toBeNull()
  expect(appleAssociation('short')).toBeNull()
  const a = appleAssociation('ABCDE12345') as { applinks: { details: Array<{ appIDs: string[]; components: Array<Record<string, string>> }> } }
  expect(a.applinks.details[0]!.appIDs).toEqual([`ABCDE12345.${APP_ID}`])
  const shown = a.applinks.details[0]!.components.map((c) => c['/'])
  expect(shown).toContain('/subcontractor/sign-in/*')
  for (const p of ['/q/*', '/pay/*', '/invoice/*', '/sign/*', '/review/*', '/tip/*', '/my-request/*', '/account/jobs/*', '/get/*']) expect(shown).toContain(p)
})
test('the Android file needs well formed SHA-256 fingerprints', () => {
  const fp = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0')).join(':').toUpperCase()
  expect(assetLinks(undefined)).toBeNull()
  expect(assetLinks('AA:BB')).toBeNull()
  const l = assetLinks(fp) as Array<{ target: { package_name: string; sha256_cert_fingerprints: string[] } }>
  expect(l[0]!.target.package_name).toBe(APP_ID)
  expect(l[0]!.target.sha256_cert_fingerprints).toEqual([fp])
})
test('every site path a slice opens is claimed, and nothing else', () => {
  // the `links` of each app slice (src/slices/*.tsx and client-links.ts), read from the source: the .tsx files need React Native
  const dir = `${APP}/src/slices`;
  const declared = new Set<string>();
  for (const f of readdirSync(dir).filter((n) => /\.(tsx|ts)$/.test(n) && n !== 'index.ts')) {
    const src = readFileSync(`${dir}/${f}`, 'utf8');
    const block = /(?:links: \{|export const links: Record<string, string> = \{)([\s\S]*?)\n\s*\}/.exec(src)?.[1] ?? '';
    for (const m of block.matchAll(/'(\/[^']*)':/g)) declared.add(m[1]!);
  }
  expect(declared.size).toBeGreaterThan(100)
  const extra = APP_PATHS.filter((p) => !declared.has(p))
  expect(extra).toEqual(['/subcontractor/sign-in', '/subcontractor/sign-in/*'])
  expect([...declared].filter((p) => !APP_PATHS.includes(p))).toEqual([])
})
test('the Android app links in app.json are the same list', () => {
  const app = JSON.parse(readFileSync(`${APP}/app.json`, 'utf8')) as { expo: { android: { intentFilters: Array<{ autoVerify: boolean; data: unknown[] }> }; ios: { associatedDomains: string[] } } }
  expect(app.expo.android.intentFilters[0]!.autoVerify).toBe(true)
  expect(app.expo.android.intentFilters[0]!.data).toEqual(APP_PATHS.map(androidData))
  expect(app.expo.ios.associatedDomains).toEqual(['applinks:cleanguys.ca'])
  expect(androidData('/q/:token')).toEqual({ scheme: 'https', host: 'cleanguys.ca', pathPattern: '/q/.*' })
  expect(androidData('/quote')).toEqual({ scheme: 'https', host: 'cleanguys.ca', path: '/quote' })
})
test('the app sends the phone check on exactly the routes the server marks', () => {
  const marked = [...MOBILE_ROUTES, ...MODULE_ROUTES].filter((r) => r.attest).map((r) => r.path).sort()
  expect([...ATTEST_PATHS].sort()).toEqual(marked)
  expect([...MOBILE_ROUTES, ...MODULE_ROUTES].filter((r) => r.attest).every((r) => r.method === 'POST' && r.auth === 'public')).toBe(true)
})
