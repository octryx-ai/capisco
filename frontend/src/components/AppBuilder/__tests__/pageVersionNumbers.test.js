import { describe, it, expect } from 'vitest';
import { internalVersion, formatVersion } from '../pages/pageVersionNumbers';

describe('page version numbers', () => {
  it('turns "major.minor" into the internal number and back', () => {
    expect(internalVersion('24.0')).toBe(24000);
    expect(internalVersion('0.35')).toBe(35);
    expect(internalVersion(undefined)).toBe(0);
    expect(formatVersion(24000)).toBe('24.0');
    expect(formatVersion(35)).toBe('0.35');
    expect(formatVersion(0)).toBe('0.0');
    expect(formatVersion(null)).toBe('0.0');
  });
});
