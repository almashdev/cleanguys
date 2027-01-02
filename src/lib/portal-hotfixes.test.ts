import { test, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

test('sql errors in deploy and CI logs: the value part is hidden, the rest is kept (CarmaCars 411ae7e7)', () => {
  const mask = (t: string) => execFileSync('sed', ['-E', '-f', 'scripts/mask-sql-errors.sed'], { input: t, encoding: 'utf8' });
  const a = mask('ERROR:  malformed record literal: "(abc,def@x.ca)"\nDETAIL:  Key (email)=(a@b.ca) already exists.\nDETAIL:  Failing row contains (1, secret).\n');
  expect(a).toContain('malformed record literal: (value hidden');
  expect(a).not.toMatch(/a@b\.ca|secret|abc,def/);
  expect(a).toContain('ERROR:  malformed record');
  const b = mask('psql:db/migrations/0001_platform.sql:9: DETAIL:  Key (id)=(5) already exists.\n');
  expect(b).not.toContain('(5)'); expect(b).toContain('psql:db/migrations/0001_platform.sql:9: DETAIL:');
});
test('the Today tiles show three a row on a phone (CarmaCars b7ac4b3f)', () => {
  const ui = readFileSync('src/features/staff/ui.tsx', 'utf8');
  expect(ui).toMatch(/TILE_GRID = 'grid grid-cols-3 /);
  // the staff Today head has its own grid, three a row on a phone (kit ui/today.css)
  expect(readFileSync('src/app/staff/page.tsx', 'utf8')).toContain('<TodayHero ');
  expect(readFileSync('src/app/admin/page.tsx', 'utf8')).toContain('${TILE_GRID} lg:grid-cols-4');
});
