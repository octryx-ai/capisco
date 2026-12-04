import type { SavedFilterPayload } from '../hooks/useTableFilters';
import type { ContainerComponent } from '../../../types/component';
import React from 'react';
import { ColumnConfig, FilterTag, SavedFilterSet } from '../shared/types';
import { SaveFilterDialog } from './SaveFilterDialog';
import { SavedFiltersManager } from './SavedFiltersManager';
import { SystemFilterDialog } from './SystemFilterDialog';
import { FilterSetBuilder } from './FilterSetBuilder';

interface TableFilterDialogsProps {
  showSaveFilterDialog: boolean;
  activeFilters: FilterTag[];
  baseSaveLocalFilterSet: (payload: SavedFilterPayload) => void;
  setShowSaveFilterDialog: React.Dispatch<React.SetStateAction<boolean>>;
  editingSystemFilter: FilterTag;
  effectiveFilterConfigs: { [k: string]: ColumnConfig & Record<string, any>; };
  getColumnConfigs: () => Record<string, ColumnConfig>;
  setActiveFilters: React.Dispatch<React.SetStateAction<FilterTag[]>>;
  setEditingSystemFilter: React.Dispatch<React.SetStateAction<FilterTag>>;
  showFilterManager: boolean;
  savedFilterSets: SavedFilterSet[];
  component: ContainerComponent;
  columns: string[];
  columnDataTypes: Record<string, string>;
  setShowFilterManager: React.Dispatch<React.SetStateAction<boolean>>;
  baseUpdateSavedFilterSets: (sets: SavedFilterSet[]) => void;
  handleEditFilters: (filterSet: SavedFilterSet) => void;
  editingFilterSet: SavedFilterSet;
  handleUpdateSingleFilterSet: (filterSet: SavedFilterSet) => void;
  setEditingFilterSet: React.Dispatch<React.SetStateAction<SavedFilterSet>>;
}

export function TableFilterDialogs({
  showSaveFilterDialog,
  activeFilters,
  baseSaveLocalFilterSet,
  setShowSaveFilterDialog,
  editingSystemFilter,
  effectiveFilterConfigs,
  getColumnConfigs,
  setActiveFilters,
  setEditingSystemFilter,
  showFilterManager,
  savedFilterSets,
  component,
  columns,
  columnDataTypes,
  setShowFilterManager,
  baseUpdateSavedFilterSets,
  handleEditFilters,
  editingFilterSet,
  handleUpdateSingleFilterSet,
  setEditingFilterSet,
}: TableFilterDialogsProps) {
  return (
    <>
      {/* Save filter dialog */}
      {showSaveFilterDialog && (
        <SaveFilterDialog 
          activeFilters={activeFilters.filter(f => f.source === 'system')}
          onSave={baseSaveLocalFilterSet}
          onCancel={() => setShowSaveFilterDialog(false)}
        />
      )}

      {/* System Filter Edit Dialog */}
      {editingSystemFilter && (
        <SystemFilterDialog
          filter={editingSystemFilter}
          mappingListId={effectiveFilterConfigs[editingSystemFilter.column]?.mappingListId}
          filterInput={effectiveFilterConfigs[editingSystemFilter.column]?.filterInput}
          columnConfig={effectiveFilterConfigs[editingSystemFilter.column]}
          tenantColumn={(getColumnConfigs()[editingSystemFilter.column] as any)?.useCustomRenderer === 'tenant'}
          onSave={(updatedFilter) => {
            setActiveFilters(prev => {
              // Remove the existing system filter for this column
              const filtered = prev.filter(f => f.column !== updatedFilter.column || f.source !== 'system');
              // Add the new/updated filter
              return [...filtered, updatedFilter];
            });
            setEditingSystemFilter(null);
            console.log('✅ System filter saved:', updatedFilter);
          }}
          onCancel={() => setEditingSystemFilter(null)}
        />
      )}

      {/* Filter manager dialog */}
      {showFilterManager && (
        <SavedFiltersManager
          savedFilterSets={savedFilterSets}
          activeFilters={activeFilters}
          columns={(() => {
          // Use columnOrder if available, fallback to columns state
          try {
            const columnOrder = component.properties?.columnOrder;
            if (columnOrder) {
              const parsed = Array.isArray(columnOrder) ? columnOrder : JSON.parse(columnOrder);
              return parsed;
            }
          } catch (e) {
            console.warn('Failed to parse columnOrder for filters:', e);
          }
          return columns;
        })()}
          columnDataTypes={columnDataTypes}
          onClose={() => setShowFilterManager(false)}
          onUpdate={baseUpdateSavedFilterSets}
          onEditFilters={handleEditFilters}
        />
      )}

      {/* Filter set builder dialog */}
      {editingFilterSet && (
        <FilterSetBuilder
          filterSet={editingFilterSet}
          activeFilters={activeFilters}
          columns={(() => {
          // Use columnOrder if available, fallback to columns state
          try {
            const columnOrder = component.properties?.columnOrder;
            if (columnOrder) {
              const parsed = Array.isArray(columnOrder) ? columnOrder : JSON.parse(columnOrder);
              return parsed;
            }
          } catch (e) {
            console.warn('Failed to parse columnOrder for filters:', e);
          }
          return columns;
        })()}
          columnDataTypes={columnDataTypes}
          onSave={handleUpdateSingleFilterSet}
          onCancel={() => setEditingFilterSet(null)}
        />
      )}
    </>
  );
}
