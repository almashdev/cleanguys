import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from './api.ts';
import { publicApi } from './api/public.ts';
import { people, serve } from '../scripts/sim-site.mjs';

// The Simulator check (almash REQ-120) looks at the app on this saved site. A page it answers with half a document shows
// "This page did not open" over the real app, and that error goes to the site's error list, so the app's own calls run here.
test('the saved site answers every page the check opens the way the real site does', async () => {
  const site = await serve(0);
  const api = createApi(`http://127.0.0.1:${site.port}/api/m/v1`, 1, { get: async () => 'saved', refresh: async () => null });
  try {
    const home = await publicApi(api.call).page('/');
    assert.ok(home.ok && Array.isArray(home.data.trail) && home.data.blocks.length > 0, 'the first tab has a page to draw');
    const other = await publicApi(api.call).page('/faq');
    assert.deepEqual([other.ok, !other.ok && other.code], [false, 'not_found'], 'no saved answer is a refusal, never an empty page');
    for (const { who, live } of people) {
      site.show(who);
      const g = await api.call<{ view: { board: object | null; live: Array<{ title: string }> } }>('crew', 'POST', '/crew/glance', {});
      assert.ok(g.ok, who);
      assert.equal(g.data.view.board === null, who === 'nothing', who);
      assert.equal(g.data.view.live[0]?.title ?? null, live, who);
      assert.ok((await api.crewHome()).ok, who);
    }
  } finally { await site.close(); }
});
