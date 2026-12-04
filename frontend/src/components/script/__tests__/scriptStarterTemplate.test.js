import { describe, expect, it } from 'vitest';
import { getDefaultScript } from '../scriptStarterTemplate';

describe('getDefaultScript', () => {
  it('picks the starter template by language', () => {
    expect(getDefaultScript('javascript')).toMatch(/^\/\/ JavaScript script\n/);
    expect(getDefaultScript(undefined)).toMatch(/^\/\/ JavaScript script\n/);
    expect(getDefaultScript('typescript')).toMatch(/^\/\/ TypeScript script\n/);
  });
});
