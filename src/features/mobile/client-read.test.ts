import { describe, expect, it } from 'vitest';
import { hasInk, readEmail, readSignUp, readStrokes, readTip } from './client-read';

describe('what the client routes read', () => {
  it('cleans an email and a sign-up', () => {
    expect(readEmail({ email: ' A@B.CA ' })).toBe('a@b.ca');
    expect(readEmail({ email: 'no' })).toBeNull();
    expect(readSignUp({ email: 'a@b.ca', password: '' })).toMatchObject({ ok: false });
    expect(readSignUp({ email: 'a@b.ca', password: 'x'.repeat(80) })).toMatchObject({ ok: false });
    expect(readSignUp({ email: 'a@b.ca', password: 'longenough1' })).toEqual({ ok: true, v: { email: 'a@b.ca', password: 'longenough1' } });
  });
  it('reads the tip the way the site does', () => {
    expect(readTip({ tip_choice: '15' })).toEqual({ tip_pct: '15' });
    expect(readTip({ tip_choice: '0' })).toEqual({});
    expect(readTip({ tip_choice: 'other', tip_amount: '12.50' })).toEqual({ tip: '12.50' });
    expect(readTip({ tip_choice: 'x1' })).toEqual({});
  });
  it('accepts a drawn signature only in range', () => {
    const line = Array.from({ length: 10 }, (_, i) => [i * 10, 20] as [number, number]);
    expect(readStrokes([line])).toHaveLength(1);
    expect(hasInk(readStrokes([line])!)).toBe(true);
    expect(hasInk(readStrokes([[[1, 1]]])!)).toBe(false);
    expect(readStrokes([])).toBeNull();
    expect(readStrokes([[[1, 2, 3]]])).toBeNull();
    expect(readStrokes([[[-1, 2]]])).toBeNull();
    expect(readStrokes([[[1, 2000]]])).toBeNull();
    expect(readStrokes([[['a', 1]]])).toBeNull();
    expect(readStrokes(Array.from({ length: 41 }, () => line))).toBeNull();
    expect(readStrokes([Array.from({ length: 401 }, () => [1, 1])])).toBeNull();
  });
});
