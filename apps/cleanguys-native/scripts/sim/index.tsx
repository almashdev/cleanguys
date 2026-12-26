// The app's entry on a Simulator only: .github/workflows/simulator-look.yml copies this file over index.ts before it builds, so
// it is never in a build for a phone. It asks the demo stack on the same Mac (scripts/walk.mjs --keep) who should be signed
// in, keeps that made-up person's sign-in, and then starts the real app.
import { useEffect, useState, type ComponentType } from 'react';
import { registerRootComponent } from 'expo';
import * as SecureStore from 'expo-secure-store';
import { startErrorReports } from '@almash/kit/native-app/problem';

const DEMO = 'http://127.0.0.1:3403/__person';
const KEYS = ['cleanguys.cookies', 'cleanguys.roles', 'cleanguys.fns', 'cleanguys.refresh', ...['client', 'crew', 'fleet', 'investor', 'staff'].map((r) => `cleanguys.token.${r}`)];
const opts = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

async function signIn() {
  const person = (await (await fetch(DEMO)).json()) as { store: Record<string, string> };
  for (const k of KEYS) { const v = person.store[k]; if (v) await SecureStore.setItemAsync(k, v, opts); else await SecureStore.deleteItemAsync(k, opts); }
}
function Demo() {
  const [App, setApp] = useState<ComponentType | null>(null);
  useEffect(() => { signIn().catch((e) => console.error('no demo person', e)).finally(() => { const real = require('./App').default as ComponentType; setApp(() => real); }); }, []);
  return App ? <App /> : null;
}
startErrorReports({ url: 'http://127.0.0.1:3403/__errors', version: 'simulator' });
registerRootComponent(Demo);
