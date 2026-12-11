#!/usr/bin/env node
// Merges apps/cleanguys-native/parity/*.json (one fragment per slice) into parity.json, then runs the kit parity check.
// A route in two fragments is an error (one slice owns each site route).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const dir = 'apps/cleanguys-native/parity';
const merged = {}; const owner = {};
for (const f of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
  for (const [route, v] of Object.entries(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')))) {
    if (route in merged) { console.error(`parity: ${route} is in ${owner[route]} and ${f}`); process.exit(1); }
    merged[route] = v; owner[route] = f;
  }
}
const sorted = Object.fromEntries(Object.entries(merged).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync('apps/cleanguys-native/parity.json', JSON.stringify(sorted, null, 2) + '\n');
const r = spawnSync('node', ['node_modules/@almash/kit/bin/native-parity-check.mjs', 'cleanguys'], { stdio: 'inherit' });
process.exit(r.status ?? 1);
