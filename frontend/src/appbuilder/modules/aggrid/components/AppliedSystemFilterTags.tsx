import type { TFunction } from 'i18next';
import { X, Edit, Save } from 'lucide-react';
import { FilterTag, ColumnFilter } from '../shared/types';
import { FilterTab } from '../../../types/UserSettings';
import { resolveI18n } from '../../../utils/textResolve';

interface AppliedSystemFilterTagsProps {
  activeFilters: FilterTag[];
  t: TFunction<'translation', undefined>;
  standardFilters: ColumnFilter[];
  columnConfigs: Record<string, any>;
  columnDisplay: (col: string) => string;
  formatFilterValue: (filter: FilterTag) => string;
  onEditFilter: (column: string) => void;
  onRemoveFilter: (column: string) => void;
  onSaveFilterSet: () => void;
  systemFilterTabs: FilterTab[];
}

export function AppliedSystemFilterTags({
  activeFilters,
  t,
  standardFilters,
  columnConfigs,
  columnDisplay,
  formatFilterValue,
  onEditFilter,
  onRemoveFilter,
  onSaveFilterSet,
  systemFilterTabs
}: AppliedSystemFilterTagsProps) {
  return (
    <>
      {/* The row appears only when system filters are active. */}
      {activeFilters.some(f => f.source === 'system') && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            width: '100%',
            marginBottom: activeFilters.some(f => f.source === 'ag-grid') ? '8px' : 0
          }}
        >
          {/*
           * The label names one kind against another, so it is worth a word
           * only when both are on screen. With a single kind there is nothing
           * to tell apart, and "System filters:" is 80 pixels spent saying
           * what the chip beside it already is.
           */}
          {activeFilters.some(f => f.source === 'ag-grid') && (
            <span style={{ fontSize: '12px', fontWeight: 500, color: 'color-mix(in srgb, var(--cs-ok) 70%, var(--apb-heading))', minWidth: '80px' }}>
              {t('filter.systemFilters', { defaultValue: 'System filters:' })}
            </span>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', flex: 1 }}>
            {activeFilters
              .filter(f => f.source === 'system')
              .map(filter => (
                <div
                  key={`system-${filter.column}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    backgroundColor: 'color-mix(in srgb, var(--cs-ok) 10%, var(--apb-surface))',
                    color: 'color-mix(in srgb, var(--cs-ok) 70%, var(--apb-heading))',
                    border: '1px solid var(--cs-ok)',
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
                    onClick={() => onEditFilter(filter.column)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      padding: '2px',
                      marginLeft: '4px',
                      color: 'color-mix(in srgb, var(--cs-ok) 70%, var(--apb-heading))'
                    }}
                    title={t('filter.editSystemFilter', { defaultValue: 'Edit system filter' })}
                  >
                    <Edit size={14} />
                  </button>
                  <button
                    onClick={() => onRemoveFilter(filter.column)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      padding: '2px',
                      marginLeft: '4px',
                      color: 'color-mix(in srgb, var(--cs-ok) 70%, var(--apb-heading))'
                    }}
                    title={t('filter.removeSystemFilter', { defaultValue: 'Remove system filter' })}
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
          </div>
          {/*
           * Save button at the end of the system filter row. Note: when SystemFilterTabs are active, the save
           * button is shown there.
           */}
          {activeFilters.filter(f => f.source === 'system').length > 0 && onSaveFilterSet && (!systemFilterTabs || systemFilterTabs.length === 0) && (
            <button
              onClick={onSaveFilterSet}
              style={{
                display: 'flex',
                alignItems: 'center',
                border: '1px solid var(--cs-ok)',
                backgroundColor: 'color-mix(in srgb, var(--cs-ok) 10%, var(--apb-surface))',
                color: 'color-mix(in srgb, var(--cs-ok) 70%, var(--apb-heading))',
                cursor: 'pointer',
                padding: '6px 12px',
                borderRadius: 'var(--apb-radius-sm)',
                fontSize: '14px',
                whiteSpace: 'nowrap'
              }}
              title={t('filter.saveSystemFilterSet', { defaultValue: 'Save system filter set' })}
            >
              <Save size={14} style={{ marginRight: '4px' }} />
              {t('common.save', { defaultValue: 'Save' })}
            </button>
          )}
        </div>
      )}
    </>
  );
}
