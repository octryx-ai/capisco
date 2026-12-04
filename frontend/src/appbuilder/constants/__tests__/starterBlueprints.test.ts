import { describe, expect, it } from 'vitest';
import {
  PAGE_BLUEPRINTS,
  SECTION_BLUEPRINTS,
  createComponentInstance
} from '../starterBlueprints';

describe('starterBlueprints', () => {
  it('instantiates every section blueprint with unique IDs and valid container metadata', () => {
    const ids = new Set<string>();
    for (const bp of SECTION_BLUEPRINTS) {
      const a = bp.build();
      const b = bp.build();
      expect(a.type).toBe('container');
      expect(a.id).not.toBe(b.id);
      expect(ids.has(a.id)).toBe(false);
      ids.add(a.id);
      for (const comp of a.components) {
        expect(comp.id).toBeTruthy();
        expect(comp.type).toBeTruthy();
        expect(comp.properties).toBeDefined();
      }
    }
  });

  it('instantiates every page blueprint with at least one section', () => {
    for (const bp of PAGE_BLUEPRINTS) {
      const containers = bp.build();
      expect(containers.length).toBeGreaterThan(0);
      containers.forEach((c) => {
        expect(c.type).toBe('container');
        expect(c.id).toBeTruthy();
      });
    }
  });

  it('creates widget instances with overrides preserved', () => {
    const comp = createComponentInstance('card', { column: 2, overrides: { title: 'SLA' } });
    expect(comp.type).toBe('card');
    expect(comp.column).toBe(2);
    expect(comp.properties?.title).toBe('SLA');
  });
});
