import { describe, it, expect } from 'vitest';
import { simpleLineDiff } from '../pages/versionLineDiff';

describe('version line diff', () => {
  it('marks removed, added and changed lines', () => {
    const rows = simpleLineDiff('a\nb\nc', 'a\nx');
    expect(rows.map((r) => r.cls)).toEqual(['', 'bg-yellow-50', 'bg-red-50']);
    expect(simpleLineDiff('', 'a\nb')[1]).toEqual({ left: '', right: 'b', cls: 'bg-green-50' });
  });
});
