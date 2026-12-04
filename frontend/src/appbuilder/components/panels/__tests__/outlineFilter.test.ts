import { describe, expect, it } from 'vitest';
import type { Container } from '../../../types';
import { filterOutline } from '../outline/outlineFilter';

const t = ((key: string, opts?: { defaultValue?: string }) => opts?.defaultValue ?? key) as any;

const containers = [
  { id: 's1', disclosureTitle: 'Overview', components: [{ id: 'w1', type: 'chart', properties: { title: 'Revenue' } }] },
  {
    id: 's2',
    disclosureTitle: 'Details',
    sectionTabs: JSON.stringify([{ id: 'orders', label: 'Orders' }]),
    components: [
      { id: 'w2', type: 'table', properties: { title: 'List', sectionTab: 'orders' } },
      { id: 'w3', type: 'text', properties: { title: 'Note' } }
    ]
  }
] as unknown as Container[];

describe('filterOutline', () => {
  it('returns every section unfiltered without a needle', () => {
    expect(filterOutline(containers, '', t).map((e) => e.components.length)).toEqual([1, 2]);
  });

  it('keeps all widgets of a section whose title matches', () => {
    const result = filterOutline(containers, 'details', t);
    expect(result).toHaveLength(1);
    expect(result[0].components).toHaveLength(2);
    expect(result[0].index).toBe(1);
  });

  it('keeps only matching widgets, including those on a matching tab', () => {
    expect(filterOutline(containers, 'revenue', t)[0].components.map((c) => c.id)).toEqual(['w1']);
    expect(filterOutline(containers, 'orders', t)[0].components.map((c) => c.id)).toEqual(['w2']);
  });

  it('drops sections without any match', () => {
    expect(filterOutline(containers, 'zzz', t)).toEqual([]);
  });
});
