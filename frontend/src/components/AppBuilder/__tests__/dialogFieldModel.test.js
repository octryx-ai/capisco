import { describe, it, expect } from 'vitest';
import { optionsToText, parseOptionsText, storedFieldCount, fieldColumn } from '../dialogs/dialogFieldModel';

describe('dialog field model', () => {
  it('round-trips select options through the "value = label" text', () => {
    const options = [{ value: 'a', label: 'Alpha' }, { value: 'b' }, { value: 'c', label: 'x = y' }];
    const text = optionsToText(options);
    expect(text).toBe('a = Alpha\nb\nc = x = y');
    expect(parseOptionsText(`${text}\n\n`)).toEqual(options);
  });

  it('counts stored fields and flags damaged JSON', () => {
    expect(storedFieldCount({ fieldsJson: '[{},{}]' })).toBe(2);
    expect(storedFieldCount({})).toBe(0);
    expect(storedFieldCount({ fieldsJson: '{oops' })).toBe('?');
  });

  it('falls back to column 1', () => {
    expect(fieldColumn({ column: '3' })).toBe(3);
    expect(fieldColumn({})).toBe(1);
  });
});
