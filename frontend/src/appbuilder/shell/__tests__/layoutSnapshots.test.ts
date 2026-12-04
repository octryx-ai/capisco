import { afterEach, describe, expect, it } from 'vitest';
import { jsonAllAdded, jsonLineDiff } from '../jsonLineDiff';
import { autosaveKey, readRecoveryCandidate, removeAutosave, writeAutosave } from '../autosaveBackup';

describe('jsonLineDiff', () => {
  it('reports a changed value as removed and added with two lines of context', () => {
    const before = JSON.stringify({ a: 1, b: 2, c: 3, d: 4, e: 5, f: 6 });
    const after = JSON.stringify({ a: 1, b: 2, c: 3, d: 40, e: 5, f: 6 });
    const diff = jsonLineDiff(before, after);
    // Record the editor's existing traversal order, which emits context after each change.
    expect(diff.map(l => `${l.type[0]}${l.lineNumber}`)).toEqual(['u3', 'u4', 'r5', 'u6', 'a5', 'u7']);
    expect(diff.find(l => l.type === 'added')?.content).toBe('  "d": 40,');
  });

  it('is empty for equal documents', () => {
    expect(jsonLineDiff('{"a":1}', '{ "a": 1 }')).toEqual([]);
  });

  it('marks every line as added for a page without a saved version', () => {
    expect(jsonAllAdded('{"a":1}')).toEqual([
      { type: 'added', content: '{', lineNumber: 1 },
      { type: 'added', content: '  "a": 1', lineNumber: 2 },
      { type: 'added', content: '}', lineNumber: 3 },
    ]);
  });
});

describe('autosave backup', () => {
  afterEach(() => localStorage.clear());

  it('offers a backup made on top of the loaded server state', () => {
    writeAutosave('7', { baseSnapshot: 'server', baseRevisionId: '0.1', layoutJson: 'local' });
    expect(readRecoveryCandidate('7', 'server')).toMatchObject({ layoutJson: 'local' });
    expect(localStorage.getItem(autosaveKey('7'))).not.toBeNull();
  });

  it('removes a backup whose server base changed', () => {
    writeAutosave('7', { baseSnapshot: 'old server', baseRevisionId: null, layoutJson: 'local' });
    expect(readRecoveryCandidate('7', 'new server')).toBeNull();
    expect(localStorage.getItem(autosaveKey('7'))).toBeNull();
  });

  it('keys pages without id as default', () => {
    writeAutosave(undefined, { baseSnapshot: 's', baseRevisionId: null, layoutJson: 'l' });
    expect(localStorage.getItem('capisco.autosave.v1:default')).not.toBeNull();
    removeAutosave(undefined);
    expect(localStorage.getItem('capisco.autosave.v1:default')).toBeNull();
  });
});
