import type { TFunction } from 'i18next';
import React from 'react';
import { ChevronDown, AlertTriangle } from 'lucide-react';
import { ColumnFilter } from '../shared/types';

interface RequiredFilterTagsProps {
  requiredMissing: boolean;
  satisfiedFilters: ColumnFilter[];
  t: TFunction<'translation', undefined>;
  columnDisplay: (col: string) => string;
  requiredMode: 'all' | 'any';
  missingFilters: ColumnFilter[];
  onOpenColumnFilter: (column: string) => void;
  mandatoryMenuRef: React.MutableRefObject<HTMLDivElement>;
  setShowMandatoryMenu: React.Dispatch<React.SetStateAction<boolean>>;
  showMandatoryMenu: boolean;
}

export function RequiredFilterTags({
  requiredMissing,
  satisfiedFilters,
  t,
  columnDisplay,
  requiredMode,
  missingFilters,
  onOpenColumnFilter,
  mandatoryMenuRef,
  setShowMandatoryMenu,
  showMandatoryMenu
}: RequiredFilterTagsProps) {
  return (
    <>
      {/* Default tags first */}
      {/* Mandatory/Required Filter Labels */}
      {(() => {
        if (!requiredMissing) return null;

        // Show green labels for satisfied mandatory filters
        const greenLabels = satisfiedFilters.map(tpl => (
          <div
            key={`tpl-set-${tpl.column}`}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: 'color-mix(in srgb, var(--cs-ok) 10%, var(--apb-surface))',
              color: 'color-mix(in srgb, var(--cs-ok) 70%, var(--apb-heading))',
              border: '1px solid var(--cs-ok)',
              borderRadius: 'var(--apb-radius-sm)',
              padding: '4px 8px',
              marginRight: 8,
              marginBottom: 8,
              fontSize: '12px'
            }}
          >
            {t('filter.columnMandatorySet', { defaultValue: '{{column}} (mandatory ✓)', column: columnDisplay(tpl.column) })}
          </div>
        ));

        // Show a red warning depending on the mode
        const warningMessage =
          requiredMode === 'all'
            ? t('filter.allMandatoryRequired', { defaultValue: 'All mandatory filters required' })
            : t('filter.atLeastOneMandatoryRequired', { defaultValue: 'At least one mandatory filter required' });

        // If only one filter is missing, open it directly
        if (missingFilters.length === 1) {
          return [
            ...greenLabels,
            <button
              key="missing-mandatory"
              onClick={() => onOpenColumnFilter && onOpenColumnFilter(missingFilters[0].column)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                background: 'color-mix(in srgb, var(--cs-danger) 10%, var(--apb-surface))',
                color: 'color-mix(in srgb, var(--cs-danger) 70%, var(--apb-heading))',
                border: '1px solid color-mix(in srgb, var(--cs-danger) 35%, var(--apb-surface))',
                borderRadius: 'var(--apb-radius-sm)',
                padding: '4px 8px',
                marginRight: 8,
                marginBottom: 8,
                fontSize: '12px',
                cursor: 'pointer'
              }}
            >
              <AlertTriangle size={14} />{' '}
              {t('filter.columnMandatory', { defaultValue: '{{column}} (mandatory)', column: columnDisplay(missingFilters[0].column) })}
            </button>
          ];
        }

        // If several filters are missing, show a dropdown
        return [
          ...greenLabels,
          <div key="missing-mandatory" ref={mandatoryMenuRef} style={{ position: 'relative', display: 'inline-block' }}>
            <button
              onClick={() => setShowMandatoryMenu(!showMandatoryMenu)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                background: 'color-mix(in srgb, var(--cs-danger) 10%, var(--apb-surface))',
                color: 'color-mix(in srgb, var(--cs-danger) 70%, var(--apb-heading))',
                border: '1px solid color-mix(in srgb, var(--cs-danger) 35%, var(--apb-surface))',
                borderRadius: 'var(--apb-radius-sm)',
                padding: '4px 8px',
                marginRight: 8,
                marginBottom: 8,
                fontSize: '12px',
                cursor: 'pointer'
              }}
            >
              <AlertTriangle size={14} /> {warningMessage} <ChevronDown size={12} />
            </button>

            {showMandatoryMenu && (
              <div
                style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  backgroundColor: 'var(--apb-surface)',
                  border: '1px solid var(--apb-border)',
                  borderRadius: 'var(--apb-radius-sm)',
                  boxShadow: 'var(--apb-shadow-float)',
                  zIndex: 1000,
                  minWidth: '200px',
                  marginTop: '2px'
                }}
              >
                {missingFilters.map((filter, index) => (
                  <button
                    key={filter.column}
                    onClick={() => {
                      setShowMandatoryMenu(false);
                      onOpenColumnFilter && onOpenColumnFilter(filter.column);
                    }}
                    style={{
                      display: 'block',
                      width: '100%',
                      textAlign: 'left',
                      padding: '8px 12px',
                      backgroundColor: 'transparent',
                      border: 'none',
                      borderBottom: index < missingFilters.length - 1 ? '1px solid var(--apb-border)' : 'none',
                      cursor: 'pointer',
                      fontSize: '14px',
                      color: 'var(--apb-text)'
                    }}
                    onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--apb-surface-sunken)')}
                    onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'transparent')}
                  >
                    {columnDisplay(filter.column)}
                  </button>
                ))}
              </div>
            )}
          </div>
        ];
      })()}
    </>
  );
}
