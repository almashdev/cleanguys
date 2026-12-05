import { expect, test } from 'vitest'
import { APP_ID, appleAssociation, assetLinks } from '@/features/mobile/app-links'

test('the Apple file needs a real ten character Team ID and names the app', () => {
  expect(appleAssociation(undefined)).toBeNull()
  expect(appleAssociation('short')).toBeNull()
  const a = appleAssociation('ABCDE12345') as { applinks: { details: Array<{ appIDs: string[]; components: Array<Record<string, string>> }> } }
  expect(a.applinks.details[0]!.appIDs).toEqual([`ABCDE12345.${APP_ID}`])
  expect(a.applinks.details[0]!.components.map((c) => c['/'])).toContain('/subcontractor/sign-in/*')
})
test('the Android file needs well formed SHA-256 fingerprints', () => {
  const fp = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0')).join(':').toUpperCase()
  expect(assetLinks(undefined)).toBeNull()
  expect(assetLinks('AA:BB')).toBeNull()
  const l = assetLinks(fp) as Array<{ target: { package_name: string; sha256_cert_fingerprints: string[] } }>
  expect(l[0]!.target.package_name).toBe(APP_ID)
  expect(l[0]!.target.sha256_cert_fingerprints).toEqual([fp])
})
