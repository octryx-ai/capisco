import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkStatic, type Environment } from '../pageCheckStatic';

/**
 * Parity with the server port (PageCheck.java): both sides run the same vectors, here and in PageCheckVectorsTest.java.
 * Expected findings use the server's field names (tileId, tileType, textKey), mapped to componentId, componentType and text.
 */
// Relative to this file (the jsdom environment gives import.meta.url no file scheme, so __dirname it is).
const VECTORS = resolve(__dirname, '../../../../../backend/src/test/resources/pagecheck/vectors');

interface Vector {
  name: string;
  layout: unknown;
  context: Environment;
  expected: Record<string, unknown>[];
}

const vectors: Vector[] = existsSync(VECTORS)
  ? readdirSync(VECTORS).filter(f => f.endsWith('.json')).sort()
    .map(f => JSON.parse(readFileSync(join(VECTORS, f), 'utf8')) as Vector)
  : [];

// The sibling backend is available in the application workspace; a standalone frontend checkout skips this.
describe.skipIf(vectors.length === 0)('page check - shared vectors with the server', () => {
  it.each(vectors.map(v => [v.name, v] as const))('%s', (_name, vector) => {
    const actual = checkStatic(vector.layout, vector.context).map(f => ({
      rule: f.rule,
      severity: f.severity,
      key: f.key,
      textKey: f.text,
      tileId: f.componentId,
      tileType: f.componentType,
      values: f.values
    }));
    expect(actual).toHaveLength(vector.expected.length);
    vector.expected.forEach((want, i) => {
      expect(actual[i]).toMatchObject(want);
      // toMatchObject lets extra keys through; the message values must match exactly, as on the server.
      expect(actual[i].values).toEqual(want.values);
    });
  });
});
