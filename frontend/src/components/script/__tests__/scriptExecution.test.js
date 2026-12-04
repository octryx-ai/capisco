import { describe, expect, it } from 'vitest';
import { aceMode, defaultScript, detectInputVariables, formValuesToInput } from '../scriptExecution';

describe('scriptExecution', () => {
  it('offers JavaScript and TypeScript only', () => {
    expect(aceMode('typescript')).toBe('typescript');
    expect(aceMode('groovy')).toBe('javascript');
    expect(defaultScript('groovy')).toContain('// JavaScript script');
    expect(defaultScript('TypeScript')).toContain('// TypeScript script');
  });

  it('finds dot and bracket input names once each', () => {
    expect(detectInputVariables('input.total + input["isActive"] + input.total')).toEqual(['total', 'isActive']);
  });

  it('converts form values by the guessed type', () => {
    expect(formValuesToInput({ total: '4.5', isActive: 'true', name: 'x' })).toEqual({ total: 4.5, isActive: true, name: 'x' });
  });
});
