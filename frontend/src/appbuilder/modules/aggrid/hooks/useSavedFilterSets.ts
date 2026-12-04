import type { Dispatch, SetStateAction } from 'react';
import { useCallback, useEffect } from 'react';
import { MutableRefObject } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { FilterOperator, FilterTag, SavedFilterItem, SavedFilterSet } from '../shared/types';
import type { SavedFilterPayload, ExtendedGridApi } from './useTableFilters';

interface UseSavedFilterSetsOptions {
  activeFilters: FilterTag[];
  toSavedFilterItem: (filter: FilterTag) => SavedFilterItem;
  setSavedFilterSets: Dispatch<SetStateAction<SavedFilterSet[]>>;
  setShowSaveFilterDialog: Dispatch<SetStateAction<boolean>>;
  savedFilterSets: SavedFilterSet[];
  gridRef: MutableRefObject<AgGridReact<any>>;
}

export function useSavedFilterSets({
  activeFilters,
  toSavedFilterItem,
  setSavedFilterSets,
  setShowSaveFilterDialog,
  savedFilterSets,
  gridRef,
}: UseSavedFilterSetsOptions) {
  const saveLocalFilterSet = useCallback((payload: SavedFilterPayload) => {
    const systemFilters = activeFilters
      .filter(filter => filter.source === 'system')
      .map(toSavedFilterItem);

    const filterSet: SavedFilterSet = {
      ...payload,
      id: `${Date.now()}`,
      filters: systemFilters,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      bgColor: '#dbe6f5',
      textColor: '#0f172a',
      borderColor: '#26497f'
    };

    setSavedFilterSets(prev => {
      const next = [...prev, filterSet];
      localStorage.setItem('aggrid-saved-filters', JSON.stringify(next));
      return next;
    });
    setShowSaveFilterDialog(false);
  }, [activeFilters, toSavedFilterItem]);

  const updateSavedFilterSets = useCallback((sets: SavedFilterSet[]) => {
    setSavedFilterSets(sets);
    localStorage.setItem('aggrid-saved-filters', JSON.stringify(sets));
  }, []);

  const updateSingleFilterSet = useCallback((set: SavedFilterSet) => {
    setSavedFilterSets(prev => {
      const updated = prev.map(existing => existing.id === set.id ? set : existing);
      localStorage.setItem('aggrid-saved-filters', JSON.stringify(updated));
      return updated;
    });
  }, []);

  const applySavedFilter = useCallback((filterId: string) => {
    const filterSet = savedFilterSets.find(set => set.id === filterId);
    if (!filterSet || !gridRef.current?.api) return;

    gridRef.current.api.setFilterModel(null);
    if (filterSet.filters.length === 0) return;

    const hasOr = filterSet.filters.some((filter, index) => index > 0 && filter.operator === FilterOperator.OR);

    if (!hasOr) {
      const filterModel: Record<string, any> = {};
      const toDate = (value: any): string | null => {
        if (value == null) return null;
        if (typeof value === 'string') return value;
        if (value instanceof Date) return value.toISOString().slice(0, 10);
        try {
          const date = new Date(value);
          return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
        } catch {
          return null;
        }
      };

      filterSet.filters.forEach(filter => {
        if (filter.filterType === 'inRange') {
          if (filter.type === 'date' || filter.type === 'datetime' || filter.type === 'timestamp') {
            const fromRaw = (filter as any).valueFrom ?? (filter as any).value?.from ?? (filter as any).value;
            const toRaw = (filter as any).valueTo ?? (filter as any).value?.to ?? null;
            const dateFrom = toDate(fromRaw);
            const dateTo = toDate(toRaw);
            if (dateFrom || dateTo) {
              filterModel[filter.column] = {
                type: 'inRange',
                dateFrom,
                dateTo,
                filterType: 'date'
              };
            }
          } else {
            filterModel[filter.column] = {
              type: 'inRange',
              filter: filter.valueFrom ?? (filter.value as any)?.from,
              filterTo: filter.valueTo ?? (filter.value as any)?.to,
              filterType: filter.type === 'number' ? 'number' : 'text'
            };
          }
        } else if (filter.type === 'date' || filter.type === 'datetime' || filter.type === 'timestamp') {
          const dateFrom = toDate((filter as any).value);
          if (dateFrom) {
            filterModel[filter.column] = {
              type: filter.filterType,
              dateFrom,
              filterType: 'date'
            };
          }
        } else if (filter.type === 'number') {
          filterModel[filter.column] = {
            type: filter.filterType,
            filter: filter.value,
            filterType: 'number'
          };
        } else {
          filterModel[filter.column] = {
            type: filter.filterType,
            filter: filter.value,
            filterType: 'text'
          };
        }
      });

      gridRef.current.api.setFilterModel(filterModel);
      return;
    }

    const extendedApi = gridRef.current.api as unknown as ExtendedGridApi;
    const conditions = filterSet.filters.map(filter => {
      const model: Record<string, any> = {};
      const toDate = (value: any): string | null => {
        if (value == null) return null;
        if (typeof value === 'string') return value;
        if (value instanceof Date) return value.toISOString().slice(0, 10);
        try {
          const date = new Date(value);
          return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
        } catch {
          return null;
        }
      };

      if (filter.filterType === 'inRange') {
        if (filter.type === 'date' || filter.type === 'datetime' || filter.type === 'timestamp') {
          const fromRaw = (filter as any).valueFrom ?? (filter as any).value?.from ?? (filter as any).value;
          const toRaw = (filter as any).valueTo ?? (filter as any).value?.to ?? null;
          const dateFrom = toDate(fromRaw);
          const dateTo = toDate(toRaw);
          if (dateFrom || dateTo) {
            model[filter.column] = {
              type: 'inRange',
              dateFrom,
              dateTo,
              filterType: 'date'
            };
          }
        } else {
          model[filter.column] = {
            type: 'inRange',
            filter: filter.valueFrom ?? (filter.value as any)?.from,
            filterTo: filter.valueTo ?? (filter.value as any)?.to,
            filterType: filter.type === 'number' ? 'number' : 'text'
          };
        }
      } else if (filter.type === 'date' || filter.type === 'datetime' || filter.type === 'timestamp') {
        const dateFrom = toDate((filter as any).value);
        if (dateFrom) {
          model[filter.column] = {
            type: filter.filterType,
            dateFrom,
            filterType: 'date'
          };
        }
      } else if (filter.type === 'number') {
        model[filter.column] = {
          type: filter.filterType,
          filter: filter.value,
          filterType: 'number'
        };
      } else {
        model[filter.column] = {
          type: filter.filterType,
          filter: filter.value,
          filterType: 'text'
        };
      }

      return { model, operator: filter.operator };
    });

    extendedApi.setExternalFilter('customFilter', (node: any) => {
      let currentResult = true;
      let currentOperator = FilterOperator.AND;

      for (let index = 0; index < conditions.length; index += 1) {
        const { model, operator } = conditions[index];
        const entries = Object.entries(model);
        let conditionResult = true;

        entries.forEach(([column, filterDefinition]) => {
          const cellValue = node.data[column];
          if (cellValue === undefined || cellValue === null) {
            conditionResult = false;
            return;
          }

          let filterInstance: any = null;
          try {
            if (typeof (extendedApi as any).getFilterInstance === 'function') {
              filterInstance = (extendedApi as any).getFilterInstance(column);
            } else if (typeof (extendedApi as any).getFilter === 'function') {
              filterInstance = (extendedApi as any).getFilter(column);
            }
          } catch (error) {
            console.warn('Unable to retrieve filter instance for column', column, error);
          }

          if (filterInstance) {
            filterInstance.setModel(filterDefinition);
            const passes = filterInstance.doesFilterPass({ node, data: node.data });
            if (!passes) {
              conditionResult = false;
            }
            filterInstance.setModel(null);
          }
        });

        if (index === 0) {
          currentResult = conditionResult;
        } else if (currentOperator === FilterOperator.AND) {
          currentResult = currentResult && conditionResult;
        } else {
          currentResult = currentResult || conditionResult;
        }

        if (index < conditions.length - 1) {
          currentOperator = conditions[index + 1].operator || FilterOperator.AND;
        }
      }

      return currentResult;
    });

    gridRef.current.api.onFilterChanged();
  }, [gridRef, savedFilterSets]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('aggrid-saved-filters');
      if (saved) {
        setSavedFilterSets(JSON.parse(saved));
      }
    } catch (error) {
      console.error('Error loading saved filters:', error);
    }
  }, []);

  return {
    saveLocalFilterSet,
    applySavedFilter,
    updateSavedFilterSets,
    updateSingleFilterSet,
  };
}
