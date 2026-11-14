import { expect, test } from 'vitest';
import { recoveryFor, reloadIfStale, STALE_BUILD } from './recover';

test('a stale server action or chunk reloads once a minute at most', () => {
  const now = 1_000_000;
  expect(recoveryFor({ message: 'Server Action "abc" was not found on the server.' }, 0, now)).toBe('reload');
  expect(recoveryFor({ message: 'ChunkLoadError: Loading chunk 12 failed.' }, 0, now)).toBe('reload');
  expect(recoveryFor({ message: 'Minified React error #441' }, 0, now)).toBe('reload');
  expect(recoveryFor({ message: 'Failed to find Server Action "x"' }, now - 30_000, now)).toBe('none');
  expect(recoveryFor({ message: 'Cannot read properties of undefined' }, 0, now)).toBe('none');
  expect(STALE_BUILD.test('UnrecognizedActionError')).toBe(true);
  expect(reloadIfStale(new Error('Server Action "x" was not found'))).toBe(false); // no window in Node: nothing reloads
});
