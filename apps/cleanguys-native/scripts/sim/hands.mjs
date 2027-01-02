// The part of the look that needs a finger (REQ-120, REQ-135), called by look.mjs with --hands: one real job photo sent through the
// crew's own form, a signature drawn, signed and held by the site, typing in the lowest field of a long form and in the chat, opened
// pages with a list, and pages opened again with no signal. Light and dark. The Duo also types while folded and is unfolded with a
// page open. hand/Hand.swift is the finger: Apple's own test runner, one short test for each stop.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HERE = join(import.meta.dirname, 'hand'); const SITE = 'http://127.0.0.1:3103/api/m/v1';
const LISTS = [['admin', 'admin/jobs'], ['admin', 'admin/customers'], ['sales', 'staff/leads'], ['crew', 'subcontractor/calendar']];
/** Words of a page that is not right, also when it was drawn. */
const WRONG = /This page did not open|This part could not be shown|No connection|did not load|Something went wrong|That was not found/;

export async function hands({ kind, id, demo, out, people, photo, sim, duo, open, become, picture, pictures, fault, only = [] }) {
  const OUT = resolve(out); let wide = false; // the open Duo on its side: its finger's pictures come turned
  const xcode = (action, more, env = {}) => spawnSync('xcodebuild', [action, '-project', 'Hand.xcodeproj', '-scheme', 'Hand', '-destination', `id=${id}`, '-derivedDataPath', 'build', ...more, 'CODE_SIGN_IDENTITY=-'],
    { cwd: HERE, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 900_000, env: { ...process.env, ...env } });
  const said = (r) => [...new Set(`${r.stdout}\n${r.stderr}`.split('\n').filter((l) => /SEEN|error:/.test(l)))].join('\n').slice(0, 2000);
  /** Runs the steps and reads what each page said: a page that did not open is a fault although it was drawn. */
  function finger(...steps) {
    const r = xcode('test-without-building', ['-only-testing:Hand/Hand/testSteps'], { TEST_RUNNER_OUT: OUT, TEST_RUNNER_STEPS: JSON.stringify(steps.map((s) => s.map(String))) }); console.log(said(r));
    const shots = steps.flatMap(([verb, a, , name]) => verb === 'shot' || verb === 'stroke' ? [a] : verb === 'holds' ? [name] : verb === 'type' ? [`${name}-keyboard`, `${name}-typed`] : verb === 'photo' ? [`${a}-picker`, `${a}-chosen`, `${a}-sending`] : verb === 'picker' ? [`${a}-picker`] : verb === 'add' ? [`${a}-chosen`, `${a}-sending`] : []);
    for (const s of shots) {
      if (!existsSync(join(OUT, `${s}.png`))) continue; pictures.push(s); if (wide) spawnSync('sips', ['-r', '90', join(OUT, `${s}.png`)]); const txt = join(OUT, `${s}.txt`);
      const bad = existsSync(txt) && readFileSync(txt, 'utf8').split('\n').find((l) => WRONG.test(l)); if (bad) fault(`${s} says "${bad.trim().slice(0, 160)}"`); else rmSync(txt, { force: true });
    }
    if (r.status !== 0) throw new Error(said(r).split('\n').filter((l) => l.includes('error:')).join(' ') || 'the finger did not run');
    return said(r);
  }
  const step = async (name, run) => { if (only.length && !only.includes(name)) return; try { await run(); } catch (e) { fault(`${name}: ${String(e.stderr || e.message).trim().slice(0, 1200)}`); await picture(`${name.replace(/\W+/g, '-')}-stopped`); } };
  const dress = async (look) => { sim('ui', id, 'appearance', look); await sleep(1500); };
  const crewJob = people.crew.find((p) => p.startsWith('subcontractor/jobs/'));

  execFileSync('xcodegen', ['-q'], { cwd: HERE }); const built = xcode('build-for-testing', []);
  if (built.status !== 0) { fault(`the finger did not build: ${said(built)}`); return; }
  // Apple's finger presses a named button on the open Duo, but a touch by its points goes to the closed screen: duoctl makes those
  if (kind === 'duo') { duo('open', '--duration', 1); await sleep(2000); duo('rotate', 'landscape'); await sleep(1500); wide = true; }
  const points = (text) => { const m = /SEEN AT ([-\d. ]+)/.exec(text); if (!m) throw new Error('the finger did not say where it stands'); return m[1].trim().split(' ').map(Number); };
  await step('photo', async () => {
    const stored = async () => {
      const { store } = await (await fetch(`${demo}/__person?who=crew`)).json();
      const r = await fetch(`${SITE}/crew/job-page/${crewJob.split('/').pop()}`, { headers: { authorization: `Bearer ${store['cleanguys.token.crew']}` } });
      const { data } = await r.json(); if (!data?.job) throw new Error(`the site did not show the job: ${r.status}`); return data.job.photos.length;
    };
    const before = await stored(); await become('crew');
    try { sim('addmedia', id, photo); } catch { console.log('photo: simctl could not add ours, one of the phone\'s own sample photos is sent'); }
    spawnSync('xcrun', ['simctl', 'privacy', id, 'grant', 'photos', 'ca.cleanguys.app']); await become('crew');
    await open(crewJob);
    if (kind !== 'duo') finger(['press', 'Add before photos'], ['photo', 'photo']);
    else { duo('tap', ...points(finger(['press', 'Add before photos'], ['picker', 'photo']))); await sleep(2000); finger(['add', 'photo']); }
    let now = before; for (let i = 0; i < 30 && now === before; i++) { await sleep(2000); now = await stored(); }
    if (now !== before + 1) throw new Error(`the site holds ${now} photos of the job, before it was ${before}: the photo was not stored`);
    console.log(`photo: stored, the job has ${now} photos (it had ${before})`);
    await open(crewJob); finger(['shot', 'photo-stored-light']); await dress('dark'); finger(['shot', 'photo-stored-dark']); await dress('light');
  });
  // strokes that once moved the page or went back a page (almash REQ-135), and then the whole way: the site must hold the agreement as signed
  await step('signature', async () => {
    const quote = people.links.find((p) => p.startsWith('q/')).slice(2); const day = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
    const { data: r = {} } = await (await fetch(`${SITE}/client/quote/${quote}/accept`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ date: day, terms: true }) })).json();
    if (!r.sign_token) throw new Error(`no agreement to sign: ${JSON.stringify(r).slice(0, 200)}`);
    await become('client'); await open(`sign/${r.sign_token}`);
    const strokes = [['sign-up', 0.2, 0.9, 0.2, 0.1], ['sign-down', 0.4, 0.1, 0.4, 0.9], ['sign-sideways', 0.15, 0.5, 0.9, 0.5]];
    const name = [['type', 'Type your full name to sign', 'Nia Test', 'sign-name'], ['enter'], ['press', 'I agree to sign']]; const sign = [['shot', 'sign-ready'], ['press', 'Sign the agreement'], ['wait', 4], ['shot', 'sign-done']];
    if (kind !== 'duo') finger(...strokes.map((l) => ['stroke', ...l]), ...name, ...sign);
    else { // the name first: pressing its box brings the page down to the signature, whose box is the 160 points over its Clear button
      const [x, top, w] = points(finger(...name, ['where', 'Clear the signature'])); const y = top - 168;
      for (const [, a, b, c, d] of strokes) { duo('swipe', x + w * a, y + 160 * b, x + w * c, y + 160 * d, '--duration', 0.5); await sleep(1500); }
      finger(...sign);
    }
    const { data: held = {} } = await (await fetch(`${SITE}/client/sign/${r.sign_token}`)).json(); console.log(`signature: the site says ${held.status}`);
    if (held.status !== 'signed') throw new Error(`the site holds the agreement as "${held.status}"`);
  });
  let allowed = false; // the app asks once before chat words reach an AI (kit AiAsk) and keeps the answer on the phone
  for (const tone of ['light', 'dark']) {
    await dress(tone);
    await step(`form ${tone}`, async () => { await become('client'); await open('account/request'); finger(['type', 'Notes (optional)', 'The gate is on the left side', `form-${tone}`]); });
    await step(`chat ${tone}`, async () => { await become('client'); await open('account/settings'); finger(['tap', 'Chat'], ['wait', 2], ['type', 'Your message', 'Do you clean gutters in winter', `chat-${tone}`], ['tap', 'Send'], ...(allowed ? [] : [['wait', 2], ['press', 'Allow and send']]), ['wait', 4], ['shot', `chat-${tone}-answer`]); allowed = true; });
    let was = null; for (const [who, page] of LISTS) await step(`${page} ${tone}`, async () => { if (who !== was) await become(who); was = who; await open(page); finger(['shot', `list-${tone}-${page.replace(/\W/g, '_')}`]); });
  }
  if (kind === 'duo') {
    await dress('light');
    await step('form folded', async () => { duo('close'); wide = false; await sleep(2500); await become('client'); await open('account/request'); finger(['type', 'Notes (optional)', 'The gate is on the left side', 'form-folded']); });
    await step('a list with a page beside it, unfolded', async () => { await become('sales'); await open(people.sales.find((p) => /^staff\/leads\/./.test(p)) ?? 'staff/leads'); await picture('fold-1-folded'); duo('open', '--duration', 1); await sleep(2500); await picture('fold-2-opened'); duo('rotate', 'portrait'); await sleep(2000); await picture('fold-3-turned'); });
    duo('open', '--duration', 1); await sleep(1500); duo('rotate', 'landscape'); await sleep(1500); wide = true;
    // a half written form while the phone is folded and opened again: the app stays up and the words stay
    await step('folding', async () => {
      const words = 'Please ring the bell twice, the dog is friendly'; await become('client'); await open('account/request'); finger(['type', 'Notes (optional)', words, 'folding-written']);
      for (const now of ['close', 'open', 'close', 'open']) { if (now === 'open') duo('open', '--duration', 1); else duo('close'); wide = now === 'open'; await sleep(3000); await picture(`folding-${pictures.length}-${now}`); }
      finger(['holds', 'Notes (optional)', words, 'folding-after']);
    });
  }
  await step('map', async () => { await become('admin'); await open('staff/visitors'); finger(['wait', 15], ['shot', 'visitors-map']); });
  // the pages are opened once with the site there, then the site is gone and the app starts again: last, nothing works after it
  await step('no signal', async () => {
    const saved = [crewJob, 'subcontractor/jobs', 'subcontractor/calendar'];
    await dress('light'); await become('crew'); for (const p of saved) await open(p);
    const site = execFileSync('lsof', ['-ti', 'tcp:3103', '-sTCP:LISTEN'], { encoding: 'utf8' }).trim().split('\n'); site.forEach((p) => process.kill(Number(p), 'SIGKILL')); await sleep(1000);
    if (await fetch('http://127.0.0.1:3103/api/health').then(() => true, () => false)) throw new Error('the site still answers');
    await become('crew');
    for (const tone of ['light', 'dark']) { await dress(tone); for (const p of saved) { await open(p); finger(['shot', `no-signal-${tone}-${p === crewJob ? 'job' : p.replace(/\W/g, '_')}`]); } }
  });
}
