import React from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2, ArrowDown, ArrowUp, Pencil } from 'lucide-react';
import { TableRow } from '../../types';
import { ModalLayer } from '../components/ModalLayer';
import { valueTypeLabel } from '../valueTypes';
import { RowIcon } from '../components/RowIcon';

interface RowsListModalProps {
  rows: TableRow[];
  onClose: () => void;
  onAddRow: () => void;
  onDeleteRow: (rowId: string) => void;
  onMoveRow: (rowId: string, direction: 'up' | 'down') => void;
  onEditRow: (rowId: string) => void;
}

/** All rows at full width: label, values, type, and the row actions. */
export const RowsListModal: React.FC<RowsListModalProps> = ({ rows, onClose, onAddRow, onDeleteRow, onMoveRow, onEditRow }) => {
  const { t } = useTranslation();
  return (
    <ModalLayer onClose={onClose}
      title={t('configureTableRows', { defaultValue: 'Configure table rows' })}
      footer={<button type="button" className="apb-prop-button apb-prop-button--primary" onClick={onClose}>{t('close', { defaultValue: 'Close' })}</button>}>
      <div className="apb-cvt-rowlist__actions">
        <span className="apb-prop-field__label">{t('configuredRows', { defaultValue: 'Configured rows ({{count}})', count: rows.length })}</span>
        <button type="button" className="apb-prop-button" onClick={onAddRow}>
          <Plus size={14} aria-hidden="true" /> {t('addRow', { defaultValue: 'Add row' })}
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="apb-cvt-rowlist__empty">{t('noRowsDefined', { defaultValue: 'No rows defined yet. Use "Add row" to create one.' })}</p>
      ) : (
        <table className="apb-cvt-table">
          <thead>
            <tr>
              <th>{t('label', { defaultValue: 'Label' })}</th>
              <th>{t('value', { defaultValue: 'Value' })}</th>
              <th>{t('type', { defaultValue: 'Type' })}</th>
              <th aria-label={t('actions', { defaultValue: 'Actions' })} />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.id}>
                <td><span className="apb-cvt-table__label"><RowIcon name={row.icon} />{row.label}</span></td>
                <td className="apb-cvt-table__vars">{(row.variables || []).map(variable => variable.name).join(', ')}</td>
                <td>{valueTypeLabel(row.variables?.[0]?.valueType || 'text', t as any)}</td>
                <td>
                  <div className="apb-cvt-table__actions">
                    <button type="button" className="apb-props-iconbutton" onClick={() => onEditRow(row.id)}
                      aria-label={t('props.contentViewTable.editRowN', { defaultValue: 'Edit row {{label}}', label: row.label })}><Pencil size={14} /></button>
                    <button type="button" className="apb-props-iconbutton" disabled={index === 0} onClick={() => onMoveRow(row.id, 'up')}
                      aria-label={t('moveUp', { defaultValue: 'Move up' })}><ArrowUp size={14} /></button>
                    <button type="button" className="apb-props-iconbutton" disabled={index === rows.length - 1} onClick={() => onMoveRow(row.id, 'down')}
                      aria-label={t('moveDown', { defaultValue: 'Move down' })}><ArrowDown size={14} /></button>
                    <button type="button" className="apb-props-iconbutton apb-prop-button--danger" onClick={() => onDeleteRow(row.id)}
                      aria-label={t('delete', { defaultValue: 'Delete' })}><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </ModalLayer>
  );
};
