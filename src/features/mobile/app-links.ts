// Universal links and app links for the native app (apps/cleanguys-native, bundle and package ca.cleanguys.app): the two
// files the stores read from cleanguys.ca/.well-known. Pure (app-links.test.ts). With no Apple Team ID or Android
// fingerprint set the files answer 404, so the site never claims a link it cannot back.
export const APP_ID = 'ca.cleanguys.app';
/** The pages the app opens: the crew sign-in link from the email (the Android filter in app.json says the same). Everything else stays in the browser. */
export const APP_PATHS = ['/subcontractor/sign-in', '/subcontractor/sign-in/*'];

export function appleAssociation(teamId: string | undefined): object | null {
  if (!teamId || !/^[A-Z0-9]{10}$/.test(teamId)) return null;
  return { applinks: { details: [{ appIDs: [`${teamId}.${APP_ID}`], components: APP_PATHS.map((p) => ({ '/': p })) }] } };
}

export function assetLinks(fingerprints: string | undefined): object[] | null {
  const list = (fingerprints ?? '').split(',').map((f) => f.trim().toUpperCase()).filter(Boolean);
  if (!list.length || !list.every((f) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f))) return null;
  return [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: APP_ID, sha256_cert_fingerprints: list } }];
}
