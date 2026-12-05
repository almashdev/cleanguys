import { describe, expect, it } from 'vitest';
import { checkItems } from '@almash/kit/search';
import { GROUPS, searchItems } from './items';

describe('site search items', () => {
  it('holds only local paths, each once, in named groups', () => {
    expect(checkItems(searchItems(), GROUPS)).toEqual([]);
  });
});
