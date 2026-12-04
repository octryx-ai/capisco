import type { TFunction } from 'i18next';
import type { ContainerComponent } from '../../../types/component';
import { resolveFilterFields } from '../utils/filterFields';
import React from 'react';
import { ColumnConfig, FilterTag, SavedFilterSet } from '../shared/types';
import { resolveColumnDisplayName } from '../shared/gridColumnDefinitions';
import FilterBar from './FilterBar';
import { TableFilterSlot } from '../../filterbar/TableFilterHost';
import { FilterTab } from '../../../types/UserSettings';
import { toSqlExpression } from '../utils/timeExpression';

interface TableFilterControlsProps {
  component: ContainerComponent;
  editMode: boolean;
  FilterPanel: 'details' | 'div';
  compactFilters: boolean;
  t: TFunction<'translation', undefined>;
  activeFilters: FilterTag[];
  getStandardFilters: () => any[];
  getColumnConfigs: () => Record<string, ColumnConfig>;
  setRuntimeFilterValues: React.Dispatch<React.SetStateAction<Record<string, any>>>;
  setRuntimeFilterOps: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  handleTabChange: (tabId: string) => void;
  activeTabId: string;
  setFilterResetRevision: React.Dispatch<React.SetStateAction<number>>;
  handleRemoveFilter: (column: string) => void;
  handleEditFilter: (column: string) => void;
  handleClearAllFilters: () => void;
  columns: string[];
  loadingRef: React.MutableRefObject<boolean>;
  loadData: (options?: { reuseNamedSnapshot?: boolean }) => Promise<void>;
  columnDataTypes: Record<string, string>;
  effectiveFilterConfigs: { [k: string]: ColumnConfig & Record<string, any> };
  setShowSaveFilterDialog: React.Dispatch<React.SetStateAction<boolean>>;
  setShowFilterManager: React.Dispatch<React.SetStateAction<boolean>>;
  savedFilterSets: SavedFilterSet[];
  baseApplySavedFilter: (filterId: string) => void;
  openColumnMenuFor: (column: string) => void;
  systemFilterTabs: FilterTab[];
  handleCreateTab: (name: string, shared: boolean) => Promise<void>;
  handleRenameTab: (tabId: string, newName: string) => Promise<void>;
  handleDeleteTab: (tabId: string) => Promise<void>;
  handleSaveCurrentFilters: (opts?: { shared?: boolean; access?: 'VIEW' | 'WRITE'; tenantId?: number; tenantIds?: number[] }) => Promise<void>;
  isDefaultTab: (tabId: string) => tabId is 'default';
  hasUnsavedChanges: boolean;
  loadingFilterSets: boolean;
}

export function TableFilterControls({
  component,
  editMode,
  FilterPanel,
  compactFilters,
  t,
  activeFilters,
  getStandardFilters,
  getColumnConfigs,
  setRuntimeFilterValues,
  setRuntimeFilterOps,
  handleTabChange,
  activeTabId,
  setFilterResetRevision,
  handleRemoveFilter,
  handleEditFilter,
  handleClearAllFilters,
  columns,
  loadingRef,
  loadData,
  columnDataTypes,
  effectiveFilterConfigs,
  setShowSaveFilterDialog,
  setShowFilterManager,
  savedFilterSets,
  baseApplySavedFilter,
  openColumnMenuFor,
  systemFilterTabs,
  handleCreateTab,
  handleRenameTab,
  handleDeleteTab,
  handleSaveCurrentFilters,
  isDefaultTab,
  hasUnsavedChanges,
  loadingFilterSets
}: TableFilterControlsProps) {
  return (
    <TableFilterSlot
      tableId={component.id}
      editMode={editMode}
      inlineEnabled={component.properties?.showFilterPanel === 'true'}
      renderInline={controls => (
        <FilterPanel>
          {compactFilters && (
            <summary style={{ padding: '8px 12px', fontSize: 14, cursor: 'pointer', borderBottom: '1px solid var(--apb-border)' }}>
              {t('workbench.filtersViews', { defaultValue: 'Filters & saved views' })} ·{' '}
              {activeFilters
                .map(f => {
                  const prefix = resolveColumnDisplayName(f.column, getStandardFilters(), getColumnConfigs());
                  const v = f.value as any;
                  return v?.type === 'relative' && v.from?.type === 'Last' && v.to?.type === 'Now'
                    ? `${prefix}: ${t('filter.time.last')} ${v.from.amount} ${t(`filter.unit.${v.from.unit}`, { defaultValue: v.from.unit })}`
                    : `${prefix}: ${typeof v === 'object' && v?.type === 'relative' ? `${toSqlExpression(v.from)} – ${toSqlExpression(v.to)}` : String(v ?? '')}`;
                })
                .join(' · ') || t('filter.noActiveFilters', { defaultValue: 'No active filters' })}
            </summary>
          )}
          {controls}
        </FilterPanel>
      )}
    >
      {({ visibleFilterCount }) => (
        <FilterBar
          presentation="workspace"
          visibleFilterCount={visibleFilterCount}
          onResetFilters={() => {
            setRuntimeFilterValues({});
            setRuntimeFilterOps({});
            handleTabChange(activeTabId);
            // A client-only reset leaves the SQL-filter signature unchanged.
            // Reload after the restored view has reached React state as well.
            setFilterResetRevision(revision => revision + 1);
          }}
          activeFilters={activeFilters}
          onRemoveFilter={handleRemoveFilter}
          onEditFilter={handleEditFilter}
          onClearAll={handleClearAllFilters}
          // standard templates
          standardFilters={getStandardFilters().filter(f =>
            resolveFilterFields({
              columns,
              columnConfigs: getColumnConfigs(),
              filters: getStandardFilters(),
              filterableFields: component.properties?.filterableFields
            }).includes(f.column)
          )}
          requiredMode={(component.properties?.requiredFilterMode as 'all' | 'any') || 'all'}
          enforceRequired={component.properties?.enforceRequiredFilters !== 'false'}
          columnDataTypes={columnDataTypes}
          columnConfigs={effectiveFilterConfigs}
          onLoadData={() => {
            if (!loadingRef.current) loadData();
          }}
          columns={resolveFilterFields({
            columns: [...columns, ...Object.keys(columnDataTypes)],
            columnConfigs: getColumnConfigs(),
            filters: getStandardFilters(),
            filterableFields: component.properties?.filterableFields
          })}
          // saved sets
          onSaveFilterSet={() => setShowSaveFilterDialog(true)}
          onManageFilterSets={() => setShowFilterManager(true)}
          savedFilterSets={savedFilterSets}
          onApplySavedFilter={baseApplySavedFilter}
          onOpenColumnFilter={openColumnMenuFor}
          // system filter tabs
          systemFilterTabs={systemFilterTabs}
          activeTabId={activeTabId}
          onTabChange={handleTabChange}
          onCreateTab={handleCreateTab}
          onRenameTab={handleRenameTab}
          onDeleteTab={handleDeleteTab}
          onSaveCurrentFilters={handleSaveCurrentFilters}
          isDefaultTab={isDefaultTab}
          hasUnsavedChanges={hasUnsavedChanges}
          loadingFilterSets={loadingFilterSets}
        />
      )}
    </TableFilterSlot>
  );
}
