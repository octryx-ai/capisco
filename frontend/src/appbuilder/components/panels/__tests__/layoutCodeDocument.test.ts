import { describe, expect, it } from 'vitest';
import {
  extractJsonErrorLine,
  serializeDocument,
  validateDocument
} from '../code/layoutCodeDocument';
import { computeLineDiff } from '../code/layoutLineDiff';

describe('layoutCodeDocument', () => {
  it('accepts an object layout and rejects wrong shapes', () => {
    expect(validateDocument('{"containers": []}', 'json')).toEqual({ ok: true, parsed: { containers: [] } });
    expect(validateDocument('[]', 'json').error).toBe('Root layout must be an object.');
    expect(validateDocument('{"containers": {}}', 'json').error).toBe('"containers" must be a list/array.');
    expect(validateDocument('{"settings": []}', 'json').error).toBe('"settings" must be an object.');
  });

  it('reports a JSON syntax error', () => {
    const result = validateDocument('{\n  "a": 1,\n}', 'json');
    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
  });

  it('derives the error line from a line or position hint', () => {
    expect(extractJsonErrorLine('x', 'Unexpected token at line 4')).toBe(4);
    expect(extractJsonErrorLine('a\nb\nc', 'Unexpected token in JSON at position 4')).toBe(3);
    expect(extractJsonErrorLine('a', 'Unexpected end')).toBeUndefined();
  });

  it('round-trips through YAML', () => {
    const doc = { settings: { title: 'Page' }, containers: [] };
    const yaml = serializeDocument(doc, 'yaml');
    expect(validateDocument(yaml, 'yaml')).toEqual({ ok: true, parsed: doc });
    expect(serializeDocument(doc, 'json')).toBe(JSON.stringify(doc, null, 2));
  });
});

describe('computeLineDiff', () => {
  it('marks changed lines as removed plus added by position', () => {
    expect(computeLineDiff('a\nb', 'a\nc\nd')).toEqual([
      { type: 'unchanged', line: 1, text: 'a' },
      { type: 'removed', line: 2, text: 'b' },
      { type: 'added', line: 2, text: 'c' },
      { type: 'added', line: 3, text: 'd' }
    ]);
  });
});
