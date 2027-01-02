import { describe, expect, it } from 'vitest';
import { answerAsk, answerStep, HOLD_EVERY } from './answering';

describe('one person answers at a time', () => {
  it('holds on the first key, again after a while, and lets go when the box is empty', () => {
    expect(answerStep('H', false, 0, 1000)).toBe('hold');
    expect(answerStep('Hi', true, 1000, 2000)).toBeNull();
    expect(answerStep('Hi there', true, 1000, 1000 + HOLD_EVERY)).toBe('hold');
    expect(answerStep('  ', true, 1000, 2000)).toBe('drop');
    expect(answerStep('', false, 0, 2000)).toBeNull();
  });
  it('takes only a conversation and one of three asks', () => {
    expect(answerAsk({ c: 'lead:5f0c', do: 'hold', staff: 'x' })).toEqual({ c: 'lead:5f0c', do: 'hold' });
    for (const bad of [null, {}, { c: 'lead:1' }, { c: 'x', do: 'hold' }, { c: 'lead:1', do: 'take' }, { c: 'lead:<b>', do: 'look' }, { c: 7, do: 'look' }]) expect(answerAsk(bad)).toBeNull();
  });
});
