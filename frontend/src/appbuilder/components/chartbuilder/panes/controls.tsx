import React, { useState } from 'react';
import type { DatasetField, DatasetFields } from '../../../chartquery/types';
import { DRAG_TYPE } from '../actions';
import type { DragPayload } from '../actions';

/** A slot a field from the list can be dropped on (x axis, metrics, split, filters). */
export const DropSlot: React.FC<{ label: string; onDrop: (payload: DragPayload) => void; children: React.ReactNode }> = ({ label, onDrop, children }) => {
  const [over, setOver] = useState(false);
  return (
    <div className="apb-cb-slot" data-over={over ? 'true' : 'false'} role="group" aria-label={label}
      onDragOver={e => { if (e.dataTransfer.types.includes(DRAG_TYPE)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setOver(true); } }}
      onDragLeave={() => setOver(false)}
      onDrop={e => {
        setOver(false);
        const raw = e.dataTransfer.getData(DRAG_TYPE);
        if (!raw) return;
        e.preventDefault();
        try { onDrop(JSON.parse(raw) as DragPayload); } catch { /* not ours */ }
      }}>
      {children}
    </div>
  );
};

export const fieldLabel = (fields: DatasetFields | null, name: string): string =>
  fields?.fields.find(f => f.name === name)?.label || name;

/** A select of the dataset's fields, limited by `accept`. */
export const FieldSelect: React.FC<{
  fields: DatasetFields | null;
  value: string;
  onChange: (name: string) => void;
  accept: (f: DatasetField) => boolean;
  label: string;
  empty?: string;
}> = ({ fields, value, onChange, accept, label, empty = '—' }) => {
  const options = (fields?.fields || []).filter(accept);
  return (
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">{empty}</option>
      {options.map(f => <option key={f.name} value={f.name}>{f.label || f.name}</option>)}
      {value && !options.some(f => f.name === value) && <option value={value}>{value}</option>}
    </select>
  );
};
