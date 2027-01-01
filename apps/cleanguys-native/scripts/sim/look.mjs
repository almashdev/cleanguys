#!/usr/bin/env node
// Opens the main screens of every role in the real app on one Simulator, and keeps a picture of each and a video of the tour.
// Called by .github/workflows/simulator-look.yml, with the demo stack of scripts/walk.mjs --keep already up on this Mac:
//   node look.mjs --kind duo|iphone|ipad --app <App.app> --demo http://127.0.0.1:3403 --out <folder> [--only client,crew; with --hands the stops, as photo,signature]
//   ... --hands --photo <a small .jpg>   a finger instead of the tour: hands.mjs, which needs xcodegen
// duoctl (DUOCTL) folds and turns the iPhone Duo Simulator; Apple's simctl cannot. The run fails when the app stopped, a fold was
// refused or a picture is missing.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const [kind, app, demo, out] = ['kind', 'app', 'demo', 'out'].map((n) => arg(n)); const only = arg('only', '').split(',').filter(Boolean);
if (!kind || !app || !demo || !out) { console.error('usage: see the top of this file'); process.exit(2); }
const byHand = process.argv.includes('--hands'); mkdirSync(out, { recursive: true });
const BUNDLE = 'ca.cleanguys.app'; const SCHEME = 'cleanguys';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (cmd, args, o = {}) => execFileSync(cmd, args, { encoding: 'utf8', timeout: 180_000, stdio: ['ignore', 'pipe', 'pipe'], ...o });
const sim = (...a) => sh('xcrun', ['simctl', ...a]);
const faults = []; const pictures = []; const began = Date.now();
const fault = (m) => { faults.push(m); console.log(`::error::${kind}: ${m}`); };

/** The newest Simulator of this kind on the Mac, made when there is none. */
function device() {
  const want = { duo: /iPhone-Duo$/, iphone: /iPhone-\d+$/, ipad: /iPad-Pro-13-inch/ }[kind];
  const newest = (a, b) => b.localeCompare(a, 'en', { numeric: true });
  const found = Object.entries(JSON.parse(sim('list', 'devices', 'available', '-j')).devices).flatMap(([rt, ds]) => ds.map((d) => ({ ...d, rt }))).filter((d) => want.test(d.deviceTypeIdentifier)).sort((a, b) => newest(a.rt, b.rt) || newest(a.deviceTypeIdentifier, b.deviceTypeIdentifier))[0];
  if (found) return found.udid;
  const rt = JSON.parse(sim('list', 'runtimes', '-j')).runtimes.filter((r) => r.isAvailable && r.platform === 'iOS').sort((a, b) => newest(a.version, b.version))[0];
  const type = JSON.parse(sim('list', 'devicetypes', '-j')).devicetypes.map((t) => t.identifier).filter((t) => want.test(t)).sort(newest)[0];
  if (!rt || !type) throw new Error(`this Mac has no ${kind} Simulator (the iPhone Duo needs Xcode 27.1, runner xcode-27)`);
  return sim('create', `look-${kind}`, type, rt.identifier).trim();
}
const id = device(); const duo = (...a) => sh('python3', [process.env.DUOCTL, '-d', id, ...a.map(String)]);
const running = () => (spawnSync('xcrun', ['simctl', 'spawn', id, 'launchctl', 'list'], { encoding: 'utf8', timeout: 60_000 }).stdout ?? '').includes(BUNDLE);
async function picture(name) {
  const file = join(out, `${name}.png`);
  try {
    if (kind === 'duo') duo('screenshot', file); else sim('io', id, 'screenshot', file);
    pictures.push(name); if (!running()) { fault(`the app was not running at ${name}`); sim('launch', id, BUNDLE); await sleep(8000); }
  } catch (e) { fault(`no picture of ${name}: ${String(e.stderr || e.message).trim().slice(0, 300)}`); }
}
/** A video of the screen that `simctl` sees: on the iPhone Duo that is the inner one, so it is only made while it is open. */
async function filmed(name, run) {
  const p = spawn('xcrun', ['simctl', 'io', id, 'recordVideo', '--codec', 'h264', '--force', join(out, `${name}.mp4`)], { stdio: 'ignore' });
  const gone = new Promise((r) => p.once('exit', r)); await sleep(2000);
  try { await run(); } finally { p.kill('SIGINT'); await Promise.race([gone, sleep(20_000)]); }
}
const people = await (await fetch(`${demo}/__people`)).json();
// the phone's own keyboard comes up only when the Mac's is not the phone's
if (byHand) spawnSync('defaults', ['write', 'com.apple.iphonesimulator', 'ConnectHardwareKeyboard', '-bool', 'false']);
sim('boot', id); sh('xcrun', ['simctl', 'bootstatus', id, '-b'], { timeout: 900_000 });
for (let i = 0; i < 40 && Number(sh('sysctl', ['-n', 'vm.loadavg']).match(/[\d.]+/)[0]) > 20; i++) await sleep(15_000); // a first start keeps a small Mac busy
// the iPhone Duo's screens can come up after the start: no fold works before that
if (kind === 'duo') for (let i = 0; ; i++) { try { duo('screenshot', '/tmp/start.png'); break; } catch (e) { if (i > 40) throw e; await sleep(15_000); } }
sim('install', id, app);
// without this the first link shows "Open in CleanGuys?" over every picture
spawnSync('xcrun', ['simctl', 'spawn', id, 'defaults', 'write', 'com.apple.launchservices.schemeapproval', `com.apple.CoreSimulator.CoreSimulatorBridge-->${SCHEME}`, BUNDLE]);
sim('status_bar', id, 'override', '--time', '9:41', '--batteryState', 'charged', '--batteryLevel', '100');

/** Signs one made-up person in, then opens the home tab and their main screens. */
async function tour(who, shape) {
  const go = await fetch(`${demo}/__person?who=${who}`); if (!go.ok) { fault(`no demo person ${who}`); return; }
  sim('launch', '--terminate-running-process', id, BUNDLE); await sleep(9000); await picture(`${who}-${shape}-home`);
  for (const p of people[who]) { sim('openurl', id, `${SCHEME}://${p}`); await sleep(4500); await picture(`${who}-${shape}-${p.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'one').replace(/[^a-z0-9]+/gi, '_')}`); }
}
if (byHand) {
  const { hands } = await import('./hands.mjs');
  // the first keyboard on a new phone shows a lesson over the keys
  spawnSync('xcrun', ['simctl', 'spawn', id, 'defaults', 'write', 'com.apple.keyboard.preferences', 'DidShowContinuousPathIntroduction', '-bool', 'true']);
  await hands({ kind, id, demo, out, people, photo: arg('photo'), sim, duo, picture, pictures, fault, only,
    become: async (w) => { await fetch(`${demo}/__person?who=${w}`); sim('launch', '--terminate-running-process', id, BUNDLE); await sleep(9000); },
    open: async (p) => { sim('openurl', id, `${SCHEME}://${p}`); await sleep(5000); } });
}
const who = byHand ? [] : Object.keys(people).filter((w) => !only.length || only.includes(w));
const step = async (name, run) => { try { await run(); } catch (e) { fault(`${name}: ${String(e.stderr || e.message).trim().slice(0, 300)}`); } };
for (const w of who) {
  if (kind !== 'duo') { await step(w, () => filmed(`${w}-video`, () => tour(w, 'tall'))); continue; }
  await step(`${w} folded`, async () => { for (let i = 0; ; i++) { try { duo('close'); break; } catch (e) { if (i > 5) throw e; await sleep(10_000); } } await sleep(2000); await tour(w, 'folded'); });
  await step(`${w} opened with the last screen up`, async () => { duo('open', '--duration', 1); await sleep(2500); await picture(`${w}-opened-same-screen`); });
  await step(`${w} open`, () => filmed(`${w}-video`, async () => { duo('rotate', 'landscape'); await sleep(1500); await tour(w, 'open'); duo('rotate', 'portrait'); await sleep(2000); await picture(`${w}-turned-same-screen`); duo('rotate', 'landscape'); }));
}
if (!byHand) await step('dark', async () => { sim('ui', id, 'appearance', 'dark'); for (const w of who) await tour(w, 'dark'); });
for (const e of await (await fetch(`${demo}/__errors`)).json()) fault(`the app reported ${JSON.stringify(e).slice(0, 700)}`); // an error page is drawn like any other page
// an app that closed by itself leaves a crash report on the Mac, also when it was opened again right after
await sleep(8000); const reports = join(homedir(), 'Library/Logs/DiagnosticReports');
for (const f of existsSync(reports) ? readdirSync(reports).filter((n) => n.endsWith('.ips') && statSync(join(reports, n)).mtimeMs > began) : []) {
  const text = readFileSync(join(reports, f), 'utf8'); if (!text.includes(BUNDLE)) continue;
  writeFileSync(join(out, f), text); fault(`the app closed by itself: ${f}`);
}
writeFileSync(join(out, 'result.json'), JSON.stringify({ kind, pictures, faults }, null, 1));
console.log(`${pictures.length} pictures, ${faults.length} faults`); process.exit(faults.length ? 1 : 0);
