import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { checkFlows } from '../../../packages/kit/src/guide-me/check.ts';
import type { Flow } from '../../../packages/kit/src/guide-me/engine.ts';

// Guide me step files (0059): whole, only CleanGuys' roles, people and portals, and every element a step names is on a
// live screen (a data-guide="..." in the code; kit check.ts, as the Almash site's flows.test.ts).
const SRC = join(__dirname, '..', '..');
const KIT = join(SRC, '..', 'packages', 'kit', 'src');
const code = (d: string): string => readdirSync(d).map((f) => { const p = join(d, f); return statSync(p).isDirectory() ? code(p) : /\.tsx?$/.test(f) ? readFileSync(p, 'utf8') : ''; }).join('\n');
const flows = readdirSync(join(__dirname, 'flows')).map((f) => JSON.parse(readFileSync(join(__dirname, 'flows', f), 'utf8')) as Flow);

describe('Guide me step files', () => {
  it('are whole and every element they name is on a live screen', () => {
    expect(checkFlows(flows, { who: ['admin', 'sales', 'dispatch', 'finance', 'client'], portals: ['staff', 'account'], code: code(SRC) + code(join(KIT, 'bug-report')), bases: { staff: '', account: '' } })).toEqual([]);
    expect(flows.length).toBeGreaterThanOrEqual(5);
  });
});
