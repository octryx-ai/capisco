import React from 'react';
import { Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { IconField, PropField, PropRow, PropSection, ToggleField } from '../../../../components/props';
import type { TableRow, ValueType } from '../../types';
import { rowBasicsSummary } from '../contentViewTableSummaries';
import { valueTypeOptions } from '../valueTypes';

interface BasicInformationSectionProps {
  row: TableRow;
  // Number of label/value column pairs of the table (default 1)
  columnCount?: number;
  onUpdateRow: (updates: Partial<TableRow>) => void;
}

/** Label, tooltip, icon, column and the type of the first value of one row. */
export const BasicInformationSection: React.FC<BasicInformationSectionProps> = ({ row, columnCount = 1, onUpdateRow }) => {
  const { t } = useTranslation();
  const tr = t as any;
  // A missing value means column 0; an already stored larger index stays selectable so it remains visible.
  const selectedColumn = typeof row.column === 'number' && row.column >= 0 ? Math.floor(row.column) : 0;
  const columnOptions = Array.from({ length: Math.max(columnCount, selectedColumn + 1) }, (_, index) => index);
  const firstType = row.variables?.[0]?.valueType || 'text';

  return (
    <PropSection id="cvt.row.basic" defaultOpen icon={<Info />} title={t('basicInformation', { defaultValue: 'Basic information' })}
      summary={rowBasicsSummary(row, tr)}>
      <PropField label={t('label', { defaultValue: 'Label' })}>
        <input type="text" value={row.label} onChange={event => onUpdateRow({ label: event.target.value })} />
      </PropField>
      <PropField label={t('contentViewTable.tooltip', { defaultValue: 'Tooltip' })}
        hint={t('contentViewTable.tooltipHint', { defaultValue: 'shown on hover; ${field} placeholders are replaced' })}>
        <input type="text" value={row.tooltip || ''} onChange={event => onUpdateRow({ tooltip: event.target.value })} />
      </PropField>
      <PropRow>
        {/* The type of the first value - the row's type for older single-value rows. */}
        <PropField label={t('valueType', { defaultValue: 'Value type' })}
          hint={row.variables?.length ? undefined : t('props.contentViewTable.typeNeedsVariable', { defaultValue: 'Add a variable first.' })}>
          <select value={firstType} disabled={!row.variables?.length}
            onChange={event => {
              const variables = [...row.variables];
              variables[0] = { ...variables[0], valueType: event.target.value as ValueType };
              onUpdateRow({ variables });
            }}>
            {valueTypeOptions(tr).map(type => <option key={type.value} value={type.value}>{type.label}</option>)}
          </select>
        </PropField>
        <PropField label={t('props.contentViewTable.column', { defaultValue: 'Column' })}
          hint={t('props.contentViewTable.labelValueColumnPairThisRow', { defaultValue: 'Label/value column pair this row is placed in.' })}>
          <select value={selectedColumn}
            onChange={event => {
              const parsed = parseInt(event.target.value, 10);
              onUpdateRow({ column: Number.isFinite(parsed) && parsed > 0 ? parsed : undefined });
            }}>
            {columnOptions.map(option => <option key={option} value={option}>
              {t('props.contentViewTable.summaryColumnN', { defaultValue: 'Column {{n}}', n: option + 1 })}
            </option>)}
          </select>
        </PropField>
      </PropRow>
      <IconField label={t('icon', { defaultValue: 'Icon' })} value={row.icon || ''}
        onChange={name => onUpdateRow({ icon: name || undefined })} />
      <ToggleField label={t('contentViewTable.copyable', { defaultValue: 'Offer a copy button for this value' })}
        checked={!!row.copyable} onChange={checked => onUpdateRow({ copyable: checked })} />
    </PropSection>
  );
};
