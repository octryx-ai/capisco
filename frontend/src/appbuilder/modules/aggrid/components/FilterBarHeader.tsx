import React from 'react';
import { Filter, Search } from 'lucide-react';
import type { ColumnFilter } from '../shared/types';
import type { TFunc } from '../../../../utils/translateFunction';

type FilterBarHeaderProps = {
  t: TFunc;
  mandatoryFilters: ColumnFilter[];
  requiredMode: 'all' | 'any';
  requiredMissing: boolean;
  onLoadData?: () => void;
  showAddForm: boolean;
  setShowAddForm: React.Dispatch<React.SetStateAction<boolean>>;
  addButtonRef: React.RefObject<HTMLButtonElement>;
  addPopoverId: string;
  addFilterPopover: React.ReactNode;
};

/** The filter bar's head: the label with the required-filter rule, the load button and the add (+) button with its popover. */
export function FilterBarHeader({
  t,
  mandatoryFilters,
  requiredMode,
  requiredMissing,
  onLoadData,
  showAddForm,
  setShowAddForm,
  addButtonRef,
  addPopoverId,
  addFilterPopover
}: FilterBarHeaderProps) {
  return (
    <>
      <div style={{ padding: '8px 12px', borderBottom: `1px solid var(--apb-border)`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, position: 'relative' }}>
          {/* Magnifier icon for loading data */}
          {onLoadData && (
            <button
              onClick={onLoadData}
              disabled={requiredMissing}
              style={{
                border: '1px solid var(--cs-ok)',
                background: 'color-mix(in srgb, var(--cs-ok) 10%, var(--apb-surface))',
                color: 'color-mix(in srgb, var(--cs-ok) 70%, var(--apb-heading))',
                cursor: requiredMissing ? 'default' : 'pointer',
                opacity: requiredMissing ? 0.5 : undefined,
                padding: '4px 6px',
                borderRadius: 'var(--apb-radius-sm)',
                display: 'flex',
                alignItems: 'center',
                fontSize: '14px'
              }}
              title={t('filter.loadWithSystemFilters', { defaultValue: 'Load data with system filters' })}
            >
              <Search size={14} />
            </button>
          )}
          <Filter size={16} style={{ color: 'var(--apb-muted)' }} />
          <span style={{ fontWeight: 500 }}>{t('filter.title', { defaultValue: 'Filter' })}</span>
          {/* Plus button between label and mode */}
          <button
            type="button"
            ref={addButtonRef}
            data-testid="filter-add-toggle"
            aria-label={t('filter.addSystemFilter', { defaultValue: 'Add system filter' })}
            aria-haspopup="dialog"
            aria-expanded={showAddForm}
            aria-controls={showAddForm ? addPopoverId : undefined}
            onClick={() => setShowAddForm(v => !v)}
            style={{
              border: '1px solid var(--apb-border)',
              background: 'var(--apb-surface)',
              color: 'var(--apb-text)',
              cursor: 'pointer',
              padding: '2px 8px',
              borderRadius: 'var(--apb-radius-sm)',
              fontSize: '14px'
            }}
            title={t('filter.addSystemFilter', { defaultValue: 'Add system filter' })}
          >
            +
          </button>
          {/*
           * The mode belongs to the moment it applies. "Mode: At least one (enforced)" stood there
           * permanently, and a rule that is always on screen is a rule nobody reads.
           */}
          <span style={{ fontSize: '12px', color: 'var(--apb-muted)', marginLeft: 8, display: showAddForm ? undefined : 'none' }}>
            {mandatoryFilters.length > 0
              ? t('filter.modeEnforced', {
                  defaultValue: 'Mode: {{mode}} (enforced)',
                  mode:
                    requiredMode === 'all'
                      ? t('filter.modeAllRequired', { defaultValue: 'All required' })
                      : t('filter.modeAtLeastOne', { defaultValue: 'At least one' })
                })
              : ''}
          </span>
          {addFilterPopover}
        </div>
      </div>
    </>
  );
}
