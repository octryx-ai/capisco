import { describe, it, expect } from 'vitest';
import { listToSave } from '../mappingList';
import type { MappingListDto } from '../../services/MappingListService';

/**
 * Round-trip test for the editing form: object in, form state, object out, identical.
 * The invented list deliberately carries a field the form does not know about.
 */
const loaded = {
  id: 1001,
  name: 'Escalation flag',
  description: 'Reference list from another application',
  type: 'STATIC',
  isActive: true,
  isSystem: false,
  createdBy: 'importer',
  createdAt: '2026-01-02T03:04:05',
  // The form does not know it - it still has to come back out unchanged.
  uuid: '11111111-2222-3333-4444-555555555555',
  items: [
    {
      id: 501,
      sourceValue: '00',
      sourceValues: [],
      displayValue: 'No escalation',
      textValue: 'No Escalation',
      customRenderer: 'icon',
      iconName: 'minus',
      iconColor: '#226f84',
      sortOrder: 0,
      isActive: true
    },
    {
      id: 502,
      sourceValues: ['10', '11'],
      displayValue: 'Mehrfach',
      textValue: 'Multi',
      customStyle: '{"fontWeight":"bold"}',
      sortOrder: 1,
      isActive: true
    }
  ]
} as unknown as MappingListDto;

/** This is how the editor fills its form from the loaded list. */
const formFrom = (list: MappingListDto) => ({
  name: list.name,
  description: list.description || '',
  type: list.type,
  items: list.items || []
});

describe('listToSave', () => {
  it('returns the same object for an unchanged form', () => {
    const saved = listToSave(loaded, formFrom(loaded));
    expect(saved).toEqual(loaded);
  });

  it('keeps a field the form does not know about', () => {
    const saved = listToSave(loaded, formFrom(loaded)) as Record<string, unknown>;
    expect(saved.uuid).toBe('11111111-2222-3333-4444-555555555555');
    expect(saved.isSystem).toBe(false);
    expect(saved.createdBy).toBe('importer');
  });

  it("keeps the entries' text value and multi values", () => {
    const saved = listToSave(loaded, formFrom(loaded));
    expect(saved.items?.[0].textValue).toBe('No Escalation');
    expect(saved.items?.[1].sourceValues).toEqual(['10', '11']);
    expect(saved.items?.[1].customStyle).toBe('{"fontWeight":"bold"}');
  });

  it('lets exactly the one change through', () => {
    const form = formFrom(loaded);
    form.items = form.items.map((entry, i) =>
      i === 0 ? { ...entry, displayValue: 'No escalation (checked)' } : entry);

    const saved = listToSave(loaded, form);

    expect(saved.items?.[0].displayValue).toBe('No escalation (checked)');
    expect(saved.items?.[0].textValue).toBe('No Escalation');
    expect(saved.items?.[1]).toEqual(loaded.items?.[1]);
    expect((saved as Record<string, unknown>).uuid)
      .toBe('11111111-2222-3333-4444-555555555555');
  });

  it('writes the position from the order in the form', () => {
    const form = formFrom(loaded);
    form.items = [form.items[1], form.items[0]];

    const saved = listToSave(loaded, form);

    expect(saved.items?.[0].id).toBe(502);
    expect(saved.items?.[0].sortOrder).toBe(0);
    expect(saved.items?.[1].id).toBe(501);
    expect(saved.items?.[1].sortOrder).toBe(1);
  });

  it('manages without a loaded object when creating', () => {
    const saved = listToSave(null, {
      name: '  New list  ',
      description: '   ',
      type: 'general',
      items: [{ displayValue: 'A', textValue: 'A' }]
    });

    expect(saved.name).toBe('New list');
    expect(saved.description).toBeUndefined();
    expect(saved.items?.[0].sortOrder).toBe(0);
  });
});
