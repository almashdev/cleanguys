// The part of the look that needs a finger (REQ-120), called by look.mjs with --hands: one real job photo sent through the crew's
// own form, typing in the lowest field of a long form and in the chat, a signature with strokes up and sideways, opened pages with a list, and pages opened again with no
// signal. Light and dark. The Duo also types while folded and is unfolded with a page open. AXe reads where things stand and touches an iPhone; duoctl touches the open iPhone Duo.
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LISTS = [['admin', 'admin/jobs'], ['admin', 'admin/customers'], ['sales', 'staff/leads'], ['crew', 'subcontractor/calendar']];
/** Words of a page that is not right, also when it was drawn. */
const WRONG = /This page did not open|This part could not be shown|No connection|did not load|Something went wrong|That was not found/;

export async function hands({ kind, id, demo, out, people, photo, sim, duo, open, become, picture, fault }) {
  const axe = (...a) => execFileSync('axe', [...a.map(String), '--udid', id], { encoding: 'utf8', timeout: 90_000, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 });
  // the Duo's touch screen can be away for a moment after an app starts
  const steady = async (run) => { for (let i = 0; ; i++) { try { return run(); } catch (e) { if (i > 9) throw e; if (kind === 'duo' && i % 3 === 2) { try { duo('state'); duo('open', '--duration', 1); } catch { /* the next turn says it */ } } await sleep(4000); } } };
  const touch = kind === 'duo' ? { tap: (x, y) => duo('tap', x, y), swipe: (x, y, x2, y2) => duo('swipe', x, y, x2, y2, '--duration', 0.5) }
    : { tap: (x, y) => axe('tap', '-x', Math.round(x), '-y', Math.round(y)), swipe: (x, y, x2, y2) => axe('swipe', '--start-x', Math.round(x), '--start-y', Math.round(y), '--end-x', Math.round(x2), '--end-y', Math.round(y2), '--duration', 0.5) };
  /** Everything with a name on the screen, and the screen's own size in points. */
  const see = () => {
    const all = []; const roots = JSON.parse(axe('describe-ui')); const walk = (n) => { if (n.frame) all.push({ type: n.type, label: n.AXLabel ?? '', value: n.AXValue ?? '', f: n.frame }); for (const c of n.children ?? []) walk(c); };
    roots.forEach(walk); const [w, h] = kind === 'duo' ? JSON.parse(duo('state')).sizePoints : [roots[0].frame.width, roots[0].frame.height];
    return { all, w, h };
  };
  const mid = (e) => [e.f.x + e.f.width / 2, e.f.y + e.f.height / 2];
  const FIELD = /^Text(Field|Area|View)$/; // a field and the words over it have the same name: the field is pressed
  // an empty long box is named by its label and its hint together
  const named = (s, name) => s.all.filter((e) => (name instanceof RegExp ? name.test(e.label) : e.label === name || (FIELD.test(e.type) && e.label.startsWith(`${name} `))) && e.f.width > 0).sort((a, b) => FIELD.test(b.type) - FIELD.test(a.type) || a.f.width * a.f.height - b.f.width * b.f.height);
  /** Finds it, pulling the page up until it stands on the screen: as low as it comes, where a keyboard would cover it. */
  async function find(name, turns = 25) {
    for (let i = 0; ; i++) {
      const s = see(); const all = named(s, name); const fields = all.filter((e) => FIELD.test(e.type)); const hit = (fields.length ? fields : all).find((e) => { const [x, y] = mid(e); return x > 0 && x < s.w && y > 20 && y < s.h * 0.88; });
      if (hit) return { hit, s };
      if (i >= turns) { writeFileSync(join(out, `not-found-${Date.now()}.json`), JSON.stringify(s, null, 1)); throw new Error(`"${name}" is not on the screen. There: ${s.all.map((e) => e.label).filter(Boolean).slice(0, 40).join(' | ').slice(0, 900)}`); }
      // a pull that starts on the signature box draws in it: it starts over the box then
      const pad = named(s, 'Clear the signature')[0]?.f.y; const from = pad && s.h * 0.7 > pad - 176 && s.h * 0.7 < pad ? pad - 190 : s.h * 0.7;
      await steady(() => touch.swipe(s.w * 0.5, from, s.w * 0.5, Math.max(40, from - s.h * 0.3))); await sleep(900);
    }
  }
  const press = async (name, turns) => { const { hit } = await find(name, turns); await steady(() => touch.tap(...mid(hit))); await sleep(1500); };
  /** The picture, and what the page says: a page that did not open is a fault although it was drawn. */
  async function look(name) {
    await picture(name);
    const said = see().all.map((e) => `${e.label} ${e.value}`).find((t) => WRONG.test(t)); if (said) fault(`${name} says "${said.trim().slice(0, 160)}"`);
  }
  /** Words through the phone's own keys on the open Duo: AXe's typing takes its touch screen away. The places are those of the wide keyboard. */
  async function keys(words) {
    const row = [['qwertyuiop', 0.123, 0.702], ['asdfghjkl', 0.165, 0.78], ['zxcvbnm', 0.248, 0.858]]; const { w, h } = see();
    for (const c of words.toLowerCase()) { const [l, x, y] = row.find(([k]) => k.includes(c)) ?? [' ', 0.498, 0.935]; await steady(() => touch.tap(w * (x + 0.0835 * l.indexOf(c)), h * y)); await sleep(150); }
  }
  /** Types in a field and says where it stands: its lower edge must be above the keyboard. */
  async function type(name, words, shot, folded = false) {
    await press(name); await sleep(1500); await look(`${shot}-keyboard`);
    if (kind === 'duo' && !folded) await keys(words); else axe('type', words); await sleep(1200); await look(`${shot}-typed`);
    const s = see(); const field = named(s, name)[0]; const board = s.all.filter((e) => /keyboard/i.test(e.type ?? '') || /^(space|return|Next keyboard|shift)$/i.test(e.label));
    const top = board.length ? Math.min(...board.map((k) => k.f.y)) : null;
    console.log(`${shot}: field ${field ? `${Math.round(field.f.y)} to ${Math.round(field.f.y + field.f.height)}` : 'not seen'}, keys from ${top === null ? 'not seen' : Math.round(top)}, screen ${Math.round(s.h)}, value ${field?.value ? 'kept' : 'empty'}`);
    if (field && top !== null && field.f.y + field.f.height > top) fault(`${shot}: the keyboard covers the field`);
    if (field && !String(field.value).toLowerCase().includes(words.toLowerCase())) fault(`${shot}: the words are not in the field`);
  }
  const step = async (name, run) => { try { await run(); } catch (e) { fault(`${name}: ${String(e.stderr || e.message).trim().slice(0, 1200)}`); await picture(`${name.replace(/\W+/g, '-')}-stopped`); } };
  const dress = async (look) => { sim('ui', id, 'appearance', look); await sleep(1500); };
  const crewJob = people.crew.find((p) => p.startsWith('subcontractor/jobs/'));

  if (kind === 'duo') { duo('open', '--duration', 1); await sleep(2000); duo('rotate', 'landscape'); await sleep(1500); }
  await step('photo', async () => {
    const stored = async () => {
      const { store } = await (await fetch(`${demo}/__person?who=crew`)).json();
      const r = await fetch(`http://127.0.0.1:3103/api/m/v1/crew/job-page/${crewJob.split('/').pop()}`, { headers: { authorization: `Bearer ${store['cleanguys.token.crew']}` } });
      const { job } = await r.json(); return job.photos.length;
    };
    try { sim('addmedia', id, photo); } catch { console.log('photo: simctl could not add ours, one of the phone\'s own sample photos is sent'); } spawnSync('xcrun', ['simctl', 'privacy', id, 'grant', 'photos', 'ca.cleanguys.app']);
    const before = await stored(); await become('crew'); await open(crewJob);
    await press('Add before photos'); await sleep(5000); await picture('photo-1-picker');
    // the phone's own photo picker is another program: when its photos are not in the list of names, its first square is pressed
    const s = see(); const first = s.all.find((e) => /^(Photo|Image|Screenshot)\b/.test(e.label) && e.f.width > 40 && e.f.width < s.w * 0.6);
    await steady(() => first ? touch.tap(...mid(first)) : touch.tap(s.w * (kind === 'duo' ? 0.35 : 0.17), s.h * 0.4));
    await sleep(1500); await picture('photo-2-chosen');
    const add = named(see(), /^(Add|Done)( \(\d+\)| \d+.*)?$/)[0]; await steady(() => add ? touch.tap(...mid(add)) : touch.tap(s.w * (kind === 'duo' ? 0.72 : 0.92), s.h * (kind === 'duo' ? 0.12 : 0.13)));
    await sleep(2500); await picture('photo-3-sending');
    let now = before; for (let i = 0; i < 20 && now === before; i++) { await sleep(2000); now = await stored(); }
    if (now !== before + 1) return fault(`the site holds ${now} photos of the job, before it was ${before}: the photo was not stored`);
    console.log(`photo: stored, the job has ${now} photos (it had ${before})`);
    await open(crewJob); await find(`Photos (${now})`); await look('photo-4-stored-light'); await dress('dark'); await look('photo-4-stored-dark'); await dress('light');
  });
  // strokes that once moved the page or went back a page (almash REQ-135): the box must stand where it stood, and hold all three
  await step('signature', async () => {
    const quote = people.links.find((p) => p.startsWith('q/')).slice(2); const day = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
    const { data: r = {} } = await (await fetch(`http://127.0.0.1:3103/api/m/v1/client/quote/${quote}/accept`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ date: day, terms: true }) })).json();
    if (!r.sign_token) throw new Error(`no agreement to sign: ${JSON.stringify(r).slice(0, 200)}`);
    await become('client'); await open(`sign/${r.sign_token}`); // the box has no name of its own for AXe: it is the 160 points over its Clear button
    const under = /^Clear the signature/; const { hit } = await find(under); const { x, width: w } = hit.f; const h = 160; const y = hit.f.y - 8 - h;
    for (const [n, a, b, c, d] of [['up', 0.2, 0.9, 0.2, 0.1], ['down', 0.4, 0.1, 0.4, 0.9], ['sideways', 0.15, 0.5, 0.9, 0.5]]) {
      await steady(() => touch.swipe(x + w * a, y + h * b, x + w * c, y + h * d)); await sleep(1500); await look(`sign-${n}`);
      const now = named(see(), under)[0]; if (!now) throw new Error(`the page went away under the stroke ${n}`);
      if (Math.abs(now.f.y - hit.f.y) > 3) fault(`the page moved ${Math.round(now.f.y - hit.f.y)} points under the stroke ${n}`);
    }
    // and it is signed: the site must hold the agreement as signed
    await press('Type your full name to sign'); if (kind === 'duo') await keys('nia test'); else axe('type', 'Nia Test'); await sleep(1000); await look('sign-name');
    if (kind === 'duo') { const { w: sw, h: sh } = see(); await steady(() => touch.tap(sw * 0.857, sh * 0.935)); } else axe('key', 40); await sleep(1500);
    await press(/^I agree to sign/); await look('sign-ready'); await press('Sign the agreement'); await sleep(4000); await look('sign-done');
    const { data: held = {} } = await (await fetch(`http://127.0.0.1:3103/api/m/v1/client/sign/${r.sign_token}`)).json(); console.log(`signature: the site says ${held.status}`);
    if (held.status !== 'signed') fault(`signature: the site holds the agreement as "${held.status}"`);
  });
  for (const tone of ['light', 'dark']) {
    await dress(tone);
    await step(`form ${tone}`, async () => { await become('client'); await open('account/request'); await type('Notes (optional)', 'The gate is on the left side', `form-${tone}`); });
    await step(`chat ${tone}`, async () => {
      await become('client'); await open('account/settings'); await press('Chat', 0); await sleep(2500); await type('Write a message', 'Do you clean gutters in winter', `chat-${tone}`);
      await press('Send', 0); await sleep(4000); await look(`chat-${tone}-answer`);
    });
    let was = null; for (const [who, page] of LISTS) await step(`${page} ${tone}`, async () => { if (who !== was) await become(who); was = who; await open(page); await look(`list-${tone}-${page.replace(/\W/g, '_')}`); });
  }
  if (kind === 'duo') {
    await dress('light');
    await step('form folded', async () => { duo('close'); await sleep(2500); await become('client'); await open('account/request'); await type('Notes (optional)', 'The gate is on the left side', 'form-folded', true); });
    await step('a list with a page beside it, unfolded', async () => { await become('sales'); await open(people.sales.find((p) => /^staff\/leads\/./.test(p)) ?? 'staff/leads'); await look('fold-1-folded'); duo('open', '--duration', 1); await sleep(2500); await look('fold-2-opened'); duo('rotate', 'portrait'); await sleep(2000); await look('fold-3-turned'); });
    duo('open', '--duration', 1); await sleep(1500); duo('rotate', 'landscape'); await sleep(1500);
  }
  // the pages are opened once with the site there, then the site is gone and the app starts again: last, nothing works after it
  await step('no signal', async () => {
    const saved = [crewJob, 'subcontractor/jobs', 'subcontractor/calendar'];
    await dress('light'); await become('crew'); for (const p of saved) await open(p);
    const site = execFileSync('lsof', ['-ti', 'tcp:3103', '-sTCP:LISTEN'], { encoding: 'utf8' }).trim().split('\n'); site.forEach((p) => process.kill(Number(p), 'SIGKILL')); await sleep(1000);
    if (await fetch('http://127.0.0.1:3103/api/health').then(() => true, () => false)) throw new Error('the site still answers');
    await become('crew');
    for (const tone of ['light', 'dark']) { await dress(tone); for (const p of saved) { await open(p); await look(`no-signal-${tone}-${p === crewJob ? 'job' : p.replace(/\W/g, '_')}`); } }
  });
}
