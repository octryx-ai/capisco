import React from 'react';
import { ArrowDown, ArrowUp, Plus, Rows, Table2, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropSection } from '../../../../components/props';
import type { TableRow, TableStyle } from '../../types';
import { getColumnCount, getRowColumnIndex } from '../../contentViewTablePresentation';
import { rowsSummary } from '../contentViewTableSummaries';
import { valueTypeLabel } from '../valueTypes';
import { RowIcon } from '../components/RowIcon';

export interface RowsSectionProps {
  rows: TableRow[];
  style: TableStyle;
  onAddRow: () => void;
  onDeleteRow: (rowId: string) => void;
  onMoveRow: (rowId: string, direction: 'up' | 'down') => void;
  onEditRow: (rowId: string) => void;
  onOpenOverview: () => void;
}

/**
 * The rows of the table as a compact list: icon, label, the values it shows,
 * type and column - one click opens the row dialog. Reorder and remove right
 * here; the wide overview is one button away.
 */
export const RowsSection: React.FC<RowsSectionProps> = ({ rows, style, onAddRow, onDeleteRow, onMoveRow, onEditRow, onOpenOverview }) => {
  const { t } = useTranslation();
  const tr = t as any;
  const columns = getColumnCount(style.columns);
  return (
    <PropSection id="cvt.content" defaultOpen icon={<Rows />} title={t('tableRows', { defaultValue: 'Table rows' })} summary={rowsSummary(rows, style, tr)}>
      <div className="apb-cvt-rowlist" data-prop-field>
        {rows.length === 0 && (
          <p className="apb-cvt-rowlist__empty">{t('noRowsDefined', { defaultValue: 'No rows defined yet. Use "Add row" to create one.' })}</p>
        )}
        {rows.map((row, index) => {
          const variables = (row.variables || []).map(variable => variable.name).filter(Boolean);
          return (
            <div key={row.id} className="apb-cvt-rowitem">
              <RowIcon name={row.icon} />
              <button
                type="button"
                className="apb-cvt-rowitem__main"
                onClick={() => onEditRow(row.id)}
                title={t('props.contentViewTable.editRowN', { defaultValue: 'Edit row {{label}}', label: row.label })}
              >
                <span className="apb-cvt-rowitem__label">{row.label || t('props.contentViewTable.unnamedRow', { defaultValue: 'Unnamed row' })}</span>
                <span className="apb-cvt-rowitem__vars">
                  {columns > 1 && `${t('props.contentViewTable.summaryColumnN', { defaultValue: 'Column {{n}}', n: getRowColumnIndex(row, columns) + 1 })} · `}
                  {variables.length ? variables.join(', ') : t('props.contentViewTable.noVariables', { defaultValue: 'No variables' })}
                </span>
              </button>
              <span className="apb-cvt-badge">{valueTypeLabel(row.variables?.[0]?.valueType || 'text', tr)}</span>
              <button
                type="button"
                className="apb-props-iconbutton"
                disabled={index === 0}
                onClick={() => onMoveRow(row.id, 'up')}
                aria-label={t('moveUp', { defaultValue: 'Move up' })}
              >
                <ArrowUp size={14} />
              </button>
              <button
                type="button"
                className="apb-props-iconbutton"
                disabled={index === rows.length - 1}
                onClick={() => onMoveRow(row.id, 'down')}
                aria-label={t('moveDown', { defaultValue: 'Move down' })}
              >
                <ArrowDown size={14} />
              </button>
              <button
                type="button"
                className="apb-props-iconbutton apb-prop-button--danger"
                onClick={() => onDeleteRow(row.id)}
                aria-label={t('props.contentViewTable.deleteRowN', { defaultValue: 'Delete row {{label}}', label: row.label })}
              >
                <Trash2 size={14} />
              </button>
            </div>
          );
        })}
      </div>
      <div className="apb-cvt-rowlist__actions">
        <button type="button" className="apb-prop-button" onClick={onAddRow}>
          <Plus size={14} aria-hidden="true" /> {t('addRow', { defaultValue: 'Add row' })}
        </button>
        <button type="button" className="apb-prop-link" onClick={onOpenOverview}>
          <Table2 size={12} aria-hidden="true" /> {t('props.contentViewTable.openOverview', { defaultValue: 'Open as table' })}
        </button>
      </div>
    </PropSection>
  );
};
