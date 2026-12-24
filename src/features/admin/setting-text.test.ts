import { describe, expect, it } from 'vitest';
import { isTable, settingText } from './setting-text';

describe('a setting in its box', () => {
  it('reads as people write it', () => {
    expect(settingText([10, 15, 20])).toBe('10, 15, 20');
    expect(settingText(true)).toBe('true'); expect(settingText(0)).toBe('0'); expect(settingText(null)).toBe('');
    expect(JSON.parse(settingText({ mon: ['09:00', '17:00'] }))).toEqual({ mon: ['09:00', '17:00'] });
    expect([isTable({}), isTable([1]), isTable(null), isTable('a')]).toEqual([true, false, false, false]);
  });
});
