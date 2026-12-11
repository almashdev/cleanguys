import { Platform } from 'react-native';
import * as AppIntegrity from '@expo/app-integrity';
import type { Attest } from './api';

// The phone check before a signed-out form (server: src/server/attest.ts in the site). iPhone: a fresh App Attest key,
// attested by Apple over the challenge and the route (the module hashes the text into the client data). Android: a Play
// Integrity standard request whose request hash is the same text; the Google Cloud project number comes from the server
// with the challenge, so it changes without a new build. A phone that cannot give a proof sends the form without one and
// the server decides.
let prepared: { project: string; ready: Promise<void> } | null = null;

export const attest: Attest = async (data, project) => {
  if (Platform.OS === 'ios') {
    if (!AppIntegrity.isSupported) return null;
    const keyId = await AppIntegrity.generateKeyAsync();
    return { platform: 'ios', key_id: keyId, attestation: await AppIntegrity.attestKeyAsync(keyId, data) };
  }
  if (Platform.OS !== 'android' || !project) return null;
  if (!prepared || prepared.project !== project) prepared = { project, ready: AppIntegrity.prepareIntegrityTokenProviderAsync(project) };
  try { await prepared.ready; } catch (e) { prepared = null; throw e; }
  return { platform: 'android', token: await AppIntegrity.requestIntegrityCheckAsync(data) };
};
