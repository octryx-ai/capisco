import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, options: any = {}) => String(options.defaultValue ?? _key).replace(/\{\{(\w+)\}\}/g, (_m: string, k: string) => String(options[k] ?? ''))
  })
}));

import { TimeEventsTab } from '../TimeEventsTab';
import { AddRelationForm } from '../AddRelationForm';
import { typeFamily } from '../ontologyDraft';

const type = (key: string, name: string, abstractType = false) => ({ key, name, plural: `${name}s`, icon: 'box', keyColumn: 'id',
  titleColumn: 'name', status: 'ACCEPTED', abstractType, properties: [{ column: 'depot_id', label: 'Depot', kind: 'KEY', visible: true }] });
const link = (sub: string, sup: string, status = 'ACCEPTED') => ({ key: `${sub}_is_${sup}`, subType: sub, superType: sup, status });
const trips = { key: 'trips', name: 'Trips', datasetKey: 'trips', table: 'trips', timeColumn: 'started_at', objectType: 'vehicle',
  objectColumn: 'tracker_id', targetColumn: 'tracker_id', status: 'ACCEPTED' };
const model: any = {
  objectTypes: [type('fleet_item', 'Fleet item', true), type('vehicle', 'Vehicle'), type('trailer', 'Trailer'), type('depot', 'Depot')],
  relations: [], timeEvents: [trips], taxonomies: [],
  specializations: [link('vehicle', 'fleet_item'), link('trailer', 'fleet_item'), link('depot', 'fleet_item', 'REJECTED')]
};

describe('abstract types in the editor', () => {
  it('knows the super types and subtypes an element may move to, leaving out rejected links', () => {
    expect(typeFamily(model, 'vehicle')).toEqual(['vehicle', 'fleet_item']);
    expect(typeFamily(model, 'fleet_item')).toEqual(['fleet_item', 'vehicle', 'trailer']);
    expect(typeFamily(model, 'depot')).toEqual(['depot']);
  });

  it('moves a time event to the abstract super type and back', () => {
    const edit = vi.fn();
    const editor: any = { model, busy: false, edit, decide: vi.fn(), decideAll: vi.fn() };
    render(<TimeEventsTab editor={editor} />);
    const owner = screen.getByRole('combobox', { name: 'Object type of Trips' });
    expect(Array.from((owner as HTMLSelectElement).options).map(o => o.text)).toEqual(['Vehicle', 'Fleet item']);
    fireEvent.change(owner, { target: { value: 'fleet_item' } });
    expect(edit.mock.calls[0][0].timeEvents[0].objectType).toBe('fleet_item');
  });

  it('relates an abstract type through its key column', () => {
    render(<AddRelationForm model={model} onAdd={vi.fn()} />);
    const [, , to] = screen.getAllByRole('combobox');
    fireEvent.change(to, { target: { value: 'fleet_item' } });
    const toColumn = screen.getAllByRole('combobox')[3] as HTMLSelectElement;
    expect(Array.from(toColumn.options).map(o => o.value)).toEqual(['', 'id', 'depot_id']);
  });
});
