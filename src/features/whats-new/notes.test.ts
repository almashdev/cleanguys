import { describe, expect, it } from 'vitest';
import { checkNotes } from '@almash/kit/whatsnew';
import { STAFF_NOTES } from './notes';

describe('what is new notes', () => {
  it('are well formed', () => { expect(checkNotes(STAFF_NOTES)).toEqual([]); });
});
