import { describe, it, expect } from 'vitest';
import { validateEntryField } from '../listEntryValidation';

describe('validateEntryField', () => {
  const column = { columnName: 'Code', isRequired: true, validationRegex: '^[A-Z]+$', columnSize: 3 };

  it('reports a missing required value', () => {
    expect(validateEntryField(column, '  ')).toBe('Code is required');
  });

  it('uses the column message when the pattern refuses the value', () => {
    expect(validateEntryField({ ...column, validationMessage: 'Capitals only' }, 'ab')).toBe('Capitals only');
  });

  it('reports a broken pattern instead of throwing', () => {
    expect(validateEntryField({ ...column, validationRegex: '[' }, 'AB')).toBe('Invalid regex pattern for Code');
  });

  it('reports a value longer than the column size', () => {
    expect(validateEntryField(column, 'ABCD')).toBe('Code exceeds maximum length of 3 characters');
  });

  it('accepts a valid value', () => {
    expect(validateEntryField(column, 'AB')).toBeNull();
  });
});
