import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { PropField, PropGroup, PropRow } from '../../components/props';
import { tooltipFields } from './observedRoc';
import type { observedText } from './observedText';

const FORMATS = ['string', 'decimal', 'integer', 'percent'] as const;

/**
 * Extra fields of the observed-point tooltip: one row per field (source
 * field, label, format). Stored as the same compact JSON list as before.
 */
export const RocTooltipFields: React.FC<{
  value: string | undefined;
  text: ReturnType<typeof observedText>;
  onChange: (json: string) => void;
}> = ({ value, text, onChange }) => {
  const extras = tooltipFields(value);
  const setExtra = (index: number, key: string, next: string) =>
    onChange(JSON.stringify(extras.map((f, i) => i === index ? { ...f, [key]: next } : f)));
  return (
    <PropGroup title={text.tooltip}>
      {extras.map((field, index) => (
        <div key={index} className="apb-prop-subcard">
          <PropRow cols={2}>
            <PropField label={text.field}>
              <input value={field.field} onChange={e => setExtra(index, 'field', e.target.value)} />
            </PropField>
            <PropField label={text.label}>
              <input value={field.label || ''} onChange={e => setExtra(index, 'label', e.target.value)} />
            </PropField>
          </PropRow>
          <div className="apb-prop-subcard__head">
            <PropField label={text.format}>
              <select value={field.format || 'string'} onChange={e => setExtra(index, 'format', e.target.value)}>
                {FORMATS.map(format => <option key={format} value={format}>{text[format]}</option>)}
              </select>
            </PropField>
            <button type="button" className="apb-props-iconbutton apb-prop-link--danger" aria-label={text.remove} title={text.remove}
              onClick={() => onChange(JSON.stringify(extras.filter((_, i) => i !== index)))}><Trash2 size={14} aria-hidden="true" /></button>
          </div>
        </div>
      ))}
      <div className="apb-list-editor__actions">
        <button type="button" className="apb-prop-button"
          onClick={() => onChange(JSON.stringify([...extras, { field: 'field', label: '', format: 'string' }]))}>
          <Plus size={14} aria-hidden="true" /> {text.add}
        </button>
      </div>
    </PropGroup>
  );
};
