import { describe, expect, it } from 'vitest';
import { foreignExtension, isJavaScriptName, scriptNameError } from '../scriptName';

describe('script name rule', () => {
  it.each(['normalize', 'normalize.js', 'NORMALIZE.JS', 'Fee rule v1.2', 'copy (copy)', ''])(
    'accepts %j',
    (name) => {
      expect(isJavaScriptName(name)).toBe(true);
      expect(scriptNameError(name)).toBeNull();
    }
  );

  it.each([['test.py', 'py'], ['deploy.sh', 'sh'], ['x.rb', 'rb'], ['Rule.Groovy ', 'groovy']])(
    'refuses %j',
    (name, ext) => {
      expect(foreignExtension(name)).toBe(ext);
      expect(isJavaScriptName(name)).toBe(false);
      expect(scriptNameError(name)).toContain(`.${ext}`);
    }
  );

  it('uses the translation when given', () => {
    const tr = (_k, fb) => `DE: ${fb}`;
    expect(scriptNameError('a.py', tr)).toMatch(/^DE: /);
  });
});
