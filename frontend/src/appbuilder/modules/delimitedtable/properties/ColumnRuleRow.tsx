import React, { useId, useState } from 'react';
import { ChevronRight, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FormatProfilePicker } from '../../../components/common/FormatProfilePicker';
import { NumberPrecisionEditor } from '../../../components/common/NumberPrecisionEditor';
import { PropField } from '../../../components/props/PropField';
import { PropRow } from '../../../components/props/PropRow';
import { ToggleField } from '../../../components/props/ToggleField';
import { inheritFormat, FormatProfiles } from '../../../utils/formatProfiles';
import { ValueColumn } from '../presentation';

/** One presentation rule: source column, title, format (shared profile or local), hidden. */
export const ColumnRuleRow: React.FC<{
  column: ValueColumn;
  index: number;
  headers: string[];
  profiles: FormatProfiles;
  open: boolean;
  onChange: (patch: Partial<ValueColumn>) => void;
  onRemove: () => void;
}> = ({ column, index, headers, profiles, open: initiallyOpen, onChange, onRemove }) => {
  const { t } = useTranslation();
  const id = useId();
  const [open, setOpen] = useState(initiallyOpen);
  const effective = inheritFormat(column, profiles);
  return (
    <div className="apb-list-row" data-open={open ? 'true' : 'false'}>
      <div className="apb-list-row__head">
        <button type="button" className="apb-list-row__title" aria-expanded={open} aria-controls={`${id}-body`} onClick={() => setOpen(!open)}>
          <ChevronRight size={14} aria-hidden="true" className="apb-prop-section__chevron" />
          <span>{column.label || column.name || String(index + 1)}</span>
        </button>
        <button
          type="button"
          className="apb-props-iconbutton"
          aria-label={t('delimitedtable.removeColumnRule', { defaultValue: 'Remove presentation rule' })}
          title={t('delimitedtable.removeColumnRule', { defaultValue: 'Remove presentation rule' })}
          onClick={onRemove}
        >
          <Trash2 size={14} />
        </button>
      </div>
      <div id={`${id}-body`} className="apb-list-row__body" hidden={!open}>
        <PropRow>
          <PropField label={t('delimitedtable.sourceColumn', { defaultValue: 'Source column' })}>
            <input type="text" value={column.name} onChange={e => onChange({ name: e.target.value })} />
          </PropField>
          <PropField label={t('delimitedtable.columnLabel', { defaultValue: 'Display title' })}>
            <input type="text" value={column.label || ''} onChange={e => onChange({ label: e.target.value })} />
          </PropField>
        </PropRow>
        <FormatProfilePicker value={column.formatProfileId || ''} onChange={formatProfileId => onChange({ formatProfileId })} />
        <PropField label={t('delimitedtable.localFormat', { defaultValue: 'Local format' })}>
          <select value={column.format || ''} onChange={e => onChange({ format: (e.target.value as ValueColumn['format']) || undefined })}>
            <option value="">{t('delimitedtable.inheritFormat', { defaultValue: 'Shared format or source text' })}</option>
            <option value="text">{t('delimitedtable.textFormat', { defaultValue: 'Text' })}</option>
            <option value="number">{t('delimitedtable.numberFormat', { defaultValue: 'Number' })}</option>
            <option value="timestamp">{t('delimitedtable.timestampFormat', { defaultValue: 'Date and time' })}</option>
          </select>
        </PropField>
        {effective.format === 'number' && <NumberPrecisionEditor value={effective} onChange={patch => onChange(patch)} fields={headers} />}
        {effective.format === 'number' && effective.numberPrecision !== 'currency' && (
          <PropField label={t('delimitedtable.decimals', { defaultValue: 'Decimal places' })}>
            <input
              type="number"
              min={0}
              max={8}
              value={column.decimals ?? ''}
              onChange={e => onChange({ decimals: e.target.value === '' ? undefined : Math.min(8, Math.max(0, Number(e.target.value))) })}
            />
          </PropField>
        )}
        <ToggleField
          label={t('delimitedtable.hideColumn', { defaultValue: 'Hide column' })}
          checked={column.hidden === true}
          onChange={hidden => onChange({ hidden })}
        />
      </div>
    </div>
  );
};
