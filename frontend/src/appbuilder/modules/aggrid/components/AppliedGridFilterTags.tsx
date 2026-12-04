import type { TFunction } from 'i18next';
import { X } from 'lucide-react';
import { FilterTag, ColumnFilter } from '../shared/types';
import { resolveI18n } from '../../../utils/textResolve';

interface AppliedGridFilterTagsProps {
  activeFilters: FilterTag[];
  t: TFunction<'translation', undefined>;
  standardFilters: ColumnFilter[];
  columnConfigs: Record<string, any>;
  columnDisplay: (col: string) => string;
  formatFilterValue: (filter: FilterTag) => string;
  onRemoveFilter: (column: string) => void;
}

export function AppliedGridFilterTags({
  activeFilters,
  t,
  standardFilters,
  columnConfigs,
  columnDisplay,
  formatFilterValue,
  onRemoveFilter
}: AppliedGridFilterTagsProps) {
  return (
    <>
      {/* Same rule: a filter the reader set is worth a row, the absence of one is not. */}
      {activeFilters.some(f => f.source === 'ag-grid') && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
          {activeFilters.some(f => f.source === 'system') && (
            <span style={{ fontSize: '12px', fontWeight: 500, color: 'color-mix(in srgb, var(--cs-accent) 75%, var(--apb-heading))', minWidth: '80px' }}>
              {t('filter.clientFilters', { defaultValue: 'Client filters:' })}
            </span>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', flex: 1 }}>
            {activeFilters
              .filter(f => f.source === 'ag-grid')
              .map(filter => (
                <div
                  key={`client-${filter.column}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    backgroundColor: 'var(--cs-accent-soft)',
                    color: 'color-mix(in srgb, var(--cs-accent) 75%, var(--apb-heading))',
                    border: '1px solid var(--cs-accent)',
                    borderRadius: 'var(--apb-radius-sm)',
                    padding: '4px 8px',
                    fontSize: '14px'
                  }}
                >
                  <span style={{ fontWeight: 500 }}>
                    {standardFilters.some(f => f.column === filter.column && f.label) || columnConfigs[filter.column]?.title
                      ? columnDisplay(filter.column)
                      : resolveI18n(filter.columnDisplayName, t) || columnDisplay(filter.column)}
                    :
                  </span>
                  <span style={{ marginLeft: '4px', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {formatFilterValue(filter)}
                  </span>
                  <button
                    onClick={() => onRemoveFilter(filter.column)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      padding: '2px',
                      marginLeft: '4px',
                      color: 'color-mix(in srgb, var(--cs-accent) 75%, var(--apb-heading))'
                    }}
                    title={t('filter.removeClientFilter', { defaultValue: 'Remove client filter' })}
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}
    </>
  );
}
