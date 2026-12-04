import type { TFunction } from 'i18next';
import { Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { SavedFilterSet, SavedFilterItem, FilterOperator } from '../shared/types';

interface FilterSetItemsTableProps {
  t: TFunction<'translation', undefined>;
  workingFilterSet: SavedFilterSet;
  updateFilterOperator: (index: number, operator: FilterOperator) => void;
  formatFilterValue: (filter: SavedFilterItem) => string;
  moveFilter: (index: number, direction: 'up' | 'down') => void;
  removeFilter: (index: number) => void;
}

export function FilterSetItemsTable({ t, workingFilterSet, updateFilterOperator, formatFilterValue, moveFilter, removeFilter }: FilterSetItemsTableProps) {
  return (
    <div style={{ marginBottom: '16px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '8px'
        }}
      >
        <h4 style={{ margin: 0, fontSize: '16px' }}>{t('filterSets.currentFilters', { defaultValue: 'Current filters' })}</h4>
      </div>

      <div
        style={{
          border: '1px solid var(--apb-border)',
          borderRadius: 'var(--apb-radius-sm)',
          overflow: 'hidden',
          maxHeight: '200px',
          overflowY: 'auto'
        }}
      >
        {workingFilterSet.filters.length === 0 ? (
          <div style={{ padding: '12px', textAlign: 'center', color: 'var(--apb-muted)' }}>{t('table.noFilters', { defaultValue: 'No filters present' })}</div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ color: 'var(--apb-heading)', backgroundColor: 'var(--apb-surface-sunken)', borderBottom: '1px solid var(--apb-border)' }}>
                <th style={{ padding: '8px', textAlign: 'left', fontSize: '14px', width: '15%' }}>{t('filterSets.operator', { defaultValue: 'Operator' })}</th>
                <th style={{ padding: '8px', textAlign: 'left', fontSize: '14px', width: '25%' }}>{t('widget.column', { defaultValue: 'Column' })}</th>
                <th style={{ padding: '8px', textAlign: 'left', fontSize: '14px', width: '40%' }}>{t('filterSets.filter', { defaultValue: 'Filter' })}</th>
                <th style={{ padding: '8px', textAlign: 'center', fontSize: '14px', width: '20%' }}>{t('builder.colActions', { defaultValue: 'Actions' })}</th>
              </tr>
            </thead>
            <tbody>
              {workingFilterSet.filters.map((filter, index) => (
                <tr key={index} style={{ borderBottom: '1px solid var(--apb-border)' }}>
                  {/* Add operator column */}
                  <td style={{ padding: '8px', fontSize: '14px' }}>
                    {index === 0 ? (
                      <span style={{ color: 'var(--apb-muted)', fontStyle: 'italic' }}>
                        {t('filterSets.firstCondition', { defaultValue: 'First condition' })}
                      </span>
                    ) : (
                      <select
                        value={filter.operator || FilterOperator.AND}
                        onChange={e => updateFilterOperator(index, e.target.value as FilterOperator)}
                        style={{
                          padding: '4px 8px',
                          border: '1px solid var(--apb-border)',
                          borderRadius: 'var(--apb-radius-sm)',
                          fontSize: '14px',
                          backgroundColor:
                            filter.operator === FilterOperator.OR ? 'color-mix(in srgb, var(--cs-warn) 14%, var(--apb-surface))' : 'var(--cs-accent-soft)',
                          color: 'color-mix(in srgb, var(--cs-danger) 75%, var(--apb-heading))'
                        }}
                      >
                        <option value={FilterOperator.AND}>{t('table.and', { defaultValue: 'AND' })}</option>
                        <option value={FilterOperator.OR}>{t('table.or', { defaultValue: 'OR' })}</option>
                      </select>
                    )}
                  </td>
                  <td style={{ padding: '8px', fontSize: '14px' }}>{filter.column}</td>
                  <td style={{ padding: '8px', fontSize: '14px' }}>{formatFilterValue(filter)}</td>
                  <td style={{ padding: '8px', textAlign: 'center' }}>
                    <div style={{ display: 'flex', justifyContent: 'center', gap: '4px' }}>
                      <button
                        onClick={() => moveFilter(index, 'up')}
                        disabled={index === 0}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          cursor: index === 0 ? 'not-allowed' : 'pointer',
                          color: index === 0 ? 'var(--apb-border-field)' : 'var(--apb-muted)',
                          display: 'flex'
                        }}
                        title={t('widget.moveUp', { defaultValue: 'Move up' })}
                      >
                        <ArrowUp size={16} />
                      </button>
                      <button
                        onClick={() => moveFilter(index, 'down')}
                        disabled={index === workingFilterSet.filters.length - 1}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          cursor: index === workingFilterSet.filters.length - 1 ? 'not-allowed' : 'pointer',
                          color: index === workingFilterSet.filters.length - 1 ? 'var(--apb-border-field)' : 'var(--apb-muted)',
                          display: 'flex'
                        }}
                        title={t('widget.moveDown', { defaultValue: 'Move down' })}
                      >
                        <ArrowDown size={16} />
                      </button>
                      <button
                        onClick={() => removeFilter(index)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          cursor: 'pointer',
                          color: 'var(--cs-danger)',
                          display: 'flex'
                        }}
                        title={t('widget.remove', { defaultValue: 'Remove' })}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
