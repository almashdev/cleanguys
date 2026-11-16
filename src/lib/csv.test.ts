import { describe, expect, it } from 'vitest';
import { csvCell, csvRows } from './csv';

describe('csv', () => {
  it('quotes commas and quotes, keeps numbers, and never writes a formula', () => {
    expect(csvCell('a, b')).toBe('"a, b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('-12.50')).toBe('-12.50');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvRows([['a', 1], [null, 'b']])).toBe('a,1\n,b\n');
  });
});
