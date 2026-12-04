import { describe, it, expect } from 'vitest';
import { page, rules } from './pageCheckStaticFixtures';

describe('named provider queries (kind=provider)', () => {
  const withProvider = (...tiles: unknown[]) => ({
    ...page(...tiles),
    queries: [{ name: 'models', kind: 'provider', providerId: 'k8s.deployments', datasetId: '', sql: '',
                params: { name: '${filter.model}' } }]
  });

  it('accepts a tile bound to a provider query as having a data source', () => {
    const found = rules(withProvider(
      { id: 't', type: 'statetimeline', properties: { queryName: 'models' } },
      { id: 'g', type: 'aggrid', properties: { queryName: 'models', columnConfigs: { name: { field: 'name' }, status: { field: 'status' } } } }));
    expect(found).not.toContain('tileWithoutQuery');
    // Columns of a provider are not readable from SQL, so the column rules stay silent rather than guess.
    expect(found).not.toContain('columnWithoutData');
    expect(found).not.toContain('fieldMappingMissing');
  });

  it('still reports a tile bound to an undefined query', () => {
    expect(rules(withProvider({ id: 't', type: 'statetimeline', properties: { queryName: 'missing' } }))).toContain('tileWithoutQuery');
  });
});
