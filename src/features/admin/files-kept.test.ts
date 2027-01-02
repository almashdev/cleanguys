import { describe, expect, it } from 'vitest';
import { dueWords } from './files-kept';

describe('Files kept', () => {
  it('says nothing is deleted while it is off', () => {
    expect(dueWords({ on: false, due: 3, kept: 1, gone: 0 })).toBe('Nothing is deleted. Turned on now, 3 files would go. 1 file past the time stays, with the reason below.');
  });
  it('says what goes while it is on', () => {
    expect(dueWords({ on: true, due: 1, kept: 0, gone: 2 })).toBe('1 file past the keep time goes within the next hours. 2 files deleted so far.');
  });
});
