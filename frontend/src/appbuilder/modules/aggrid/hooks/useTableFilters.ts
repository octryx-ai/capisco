import { useSystemFilterQuery } from './useSystemFilterQuery';
import { useSavedFilterSets } from './useSavedFilterSets';
 
import { useCallback, useState } from 'react';
import { MutableRefObject } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { GridApi } from 'ag-grid-community';
import {
  ColumnConfig,
  FilterOperator,
  FilterTag,
  SavedFilterItem,
  SavedFilterSet
} from '../shared/types';
import { resolveColumnDisplayName } from '../shared/gridColumnDefinitions';
import { translate } from '../../../utils/translate';

interface ComponentLike {
  properties?: Record<string, any>;
}

export interface SavedFilterPayload
  extends Omit<SavedFilterSet, 'id' | 'createdAt' | 'updatedAt' | 'bgColor' | 'textColor' | 'borderColor'> {}

export interface RequiredFilterStatus {
  ok: boolean;
  message?: string;
}

interface ExtendedGridApi extends GridApi<any> {
  setExternalFilter(key: string, callback: (node: any) => boolean): void;
  getFilterInstance(key: string): any;
}

interface UseTableFiltersParams {
  component: ComponentLike;
  gridRef: MutableRefObject<AgGridReact | null>;
  getColumnConfigs: () => Record<string, ColumnConfig>;
  columnDataTypes: Record<string, string>;
  getValidColumns: () => string[];
}

export interface UseTableFiltersResult {
  activeFilters: FilterTag[];
  setActiveFilters: React.Dispatch<React.SetStateAction<FilterTag[]>>;
  runtimeFilterValues: Record<string, any>;
  setRuntimeFilterValues: React.Dispatch<React.SetStateAction<Record<string, any>>>;
  runtimeFilterOps: Record<string, string>;
  setRuntimeFilterOps: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  savedFilterSets: SavedFilterSet[];
  setSavedFilterSets: React.Dispatch<React.SetStateAction<SavedFilterSet[]>>;
  showSaveFilterDialog: boolean;
  setShowSaveFilterDialog: React.Dispatch<React.SetStateAction<boolean>>;
  showFilterManager: boolean;
  setShowFilterManager: React.Dispatch<React.SetStateAction<boolean>>;
  editingSystemFilter: FilterTag | null;
  setEditingSystemFilter: React.Dispatch<React.SetStateAction<FilterTag | null>>;
  editingFilterSet: SavedFilterSet | null;
  setEditingFilterSet: React.Dispatch<React.SetStateAction<SavedFilterSet | null>>;
  getStandardFilters: () => any[];
  getEffectiveFilters: () => any[];
  getDefaultSystemFilters: () => any[];
  requiredFiltersSatisfied: () => RequiredFilterStatus;
  applyFiltersToQuery: (originalQuery: string) => string;
  addUserFilter: (def: {
    column: string;
    type: string;
    operator: string;
    value?: any;
    valueTo?: any;
  }) => void;
  editFilter: (column: string) => void;
  removeFilter: (column: string) => void;
  clearAllFilters: () => void;
  saveLocalFilterSet: (payload: SavedFilterPayload) => void;
  applySavedFilter: (filterId: string) => void;
  updateSavedFilterSets: (sets: SavedFilterSet[]) => void;
  updateSingleFilterSet: (set: SavedFilterSet) => void;
  quoteValue: (column: string, raw: any) => string;
  buildWhereFromFilters: () => string;
}

export const useTableFilters = ({
  component,
  gridRef,
  getColumnConfigs,
  columnDataTypes,
  getValidColumns
}: UseTableFiltersParams): UseTableFiltersResult => {
  const [activeFilters, setActiveFilters] = useState<FilterTag[]>([]);
  const [savedFilterSets, setSavedFilterSets] = useState<SavedFilterSet[]>([]);
  const [showSaveFilterDialog, setShowSaveFilterDialog] = useState(false);
  const [showFilterManager, setShowFilterManager] = useState(false);
  const [editingSystemFilter, setEditingSystemFilter] = useState<FilterTag | null>(null);
  const [editingFilterSet, setEditingFilterSet] = useState<SavedFilterSet | null>(null);
  const [runtimeFilterValues, setRuntimeFilterValues] = useState<Record<string, any>>({});
  const [runtimeFilterOps, setRuntimeFilterOps] = useState<Record<string, string>>({});

  const toSavedFilterItem = useCallback((filter: FilterTag): SavedFilterItem => ({
    column: filter.column,
    type: filter.type,
    filterType: filter.filterType || filter.operator || 'equals',
    value: filter.value,
    valueTo: filter.valueTo,
    valueFrom: filter.valueFrom,
    operator: filter.operator as FilterOperator | undefined
  }), []);

  const getStandardFilters = useCallback((): any[] => {
    try {
      if (component.properties?.filters) {
        return JSON.parse(component.properties.filters);
      }
    } catch (error) {
      console.error('Error parsing filters:', error);
    }
    return [];
  }, [component.properties?.filters]);

  const getEffectiveFilters = useCallback((): any[] => {
    const templates = getStandardFilters();
    return templates.map((template: any) => {
      const column = template.column;
      const runtimeValue = runtimeFilterValues[column];
      const runtimeOperator = runtimeFilterOps[column];
      const merged: any = { ...template };
      if (runtimeOperator != null) merged.operator = runtimeOperator;
      if (runtimeValue != null && String(runtimeValue).trim() !== '') {
        merged.value = runtimeValue;
      }
      return merged;
    });
  }, [getStandardFilters, runtimeFilterValues, runtimeFilterOps]);

  const getDefaultSystemFilters = useCallback((): any[] => {
    try {
      if (component.properties?.defaultSystemFilters) {
        return JSON.parse(component.properties.defaultSystemFilters);
      }
    } catch (error) {
      console.error('Error parsing default system filters:', error);
    }
    return [];
  }, [component.properties?.defaultSystemFilters]);

  const requiredFiltersSatisfied = useCallback((): RequiredFilterStatus => {
    const enforce = component.properties?.enforceRequiredFilters !== 'false';
    if (!enforce) return { ok: true };

    const mode = (component.properties?.requiredFilterMode as 'all' | 'any') || 'all';
    const templates = getStandardFilters();
    if (!templates || templates.length === 0) return { ok: true };

    const explicit = templates.filter((filter: any) => filter?.required === true);
    const mandatory = explicit.length > 0 ? explicit : templates;

    const satisfiedCount = mandatory.filter((filter: any) => {
      const column = filter.column;
      const runtimeVal = runtimeFilterValues[column];
      const hasRuntime = runtimeVal != null && String(runtimeVal).trim() !== '';
      const hasActiveFilter = activeFilters.some(tag => tag.column === column);
      return hasRuntime || hasActiveFilter;
    }).length;

    const ok = mode === 'all' ? satisfiedCount === mandatory.length : satisfiedCount >= 1;
    if (!ok) {
      return { ok: false };
    }
    return { ok: true };
  }, [
    component.properties?.enforceRequiredFilters,
    component.properties?.requiredFilterMode,
    getStandardFilters,
    runtimeFilterValues,
    activeFilters
  ]);

  const {
    applyFiltersToQuery,
    quoteValue,
    buildWhereFromFilters,
  } = useSystemFilterQuery({
    getColumnConfigs,
    columnDataTypes,
    getEffectiveFilters,
    activeFilters,
    getValidColumns,
  });

  const addUserFilter = useCallback((definition: {
    column: string;
    type: string;
    operator: string;
    value?: any;
    valueTo?: any;
  }) => {
    const { column, type, operator, value, valueTo } = definition;
    const display = resolveColumnDisplayName(column, getStandardFilters(), getColumnConfigs());
    const labelParts: string[] = [display];

    switch (operator) {
      case 'equals':
        labelParts.push('=');
        break;
      case 'not_equals':
        labelParts.push('<>');
        break;
      case 'contains':
        labelParts.push(translate('table.op.containsWord', 'contains'));
        break;
      case 'starts_with':
        labelParts.push(translate('table.op.startsWithWord', 'starts with'));
        break;
      case 'ends_with':
        labelParts.push(translate('table.op.endsWithWord', 'ends with'));
        break;
      case 'greater_than':
        labelParts.push('>');
        break;
      case 'less_than':
        labelParts.push('<');
        break;
      case 'between':
        labelParts.push(translate('table.op.betweenWord', 'between'));
        break;
      default:
        labelParts.push(operator);
    }

    if (operator === 'between') {
      labelParts.push(translate('table.op.betweenValues', '{{from}} and {{to}}', { from: value, to: valueTo ?? '' }));
    } else if (Array.isArray(value)) {
      labelParts.push(value.join(', '));
    } else {
      labelParts.push(String(value ?? ''));
    }

    const filterTag: FilterTag = {
      column,
      columnDisplayName: display,
      operator,
      value,
      valueTo,
      type,
      filterType: operator,
      label: labelParts.join(' '),
      active: true,
      source: 'system'
    };

    setActiveFilters(prev => {
      const withoutColumn = prev.filter(item => item.column !== column || item.source !== 'system');
      return [...withoutColumn, filterTag];
    });
  }, [getStandardFilters, getColumnConfigs]);

  const editFilter = useCallback((column: string) => {
    const filter = activeFilters.find(tag => tag.column === column);
    if (filter) {
      setEditingSystemFilter(filter);
    }
  }, [activeFilters]);

  const removeFilter = useCallback((column: string) => {
    setActiveFilters(prev => prev.filter(tag => tag.column !== column));
    if (gridRef.current?.api) {
      const currentModel = gridRef.current.api.getFilterModel() || {};
      if (currentModel[column]) {
        delete currentModel[column];
        gridRef.current.api.setFilterModel(currentModel);
      }
    }
  }, [gridRef]);

  const clearAllFilters = useCallback(() => {
    setActiveFilters(prev => prev.filter(filter => filter.source === 'ag-grid'));
    setRuntimeFilterValues({});
    setRuntimeFilterOps({});
  }, []);

  const {
    saveLocalFilterSet,
    applySavedFilter,
    updateSavedFilterSets,
    updateSingleFilterSet,
  } = useSavedFilterSets({
    activeFilters,
    toSavedFilterItem,
    setSavedFilterSets,
    setShowSaveFilterDialog,
    savedFilterSets,
    gridRef,
  });

  return {
    activeFilters,
    setActiveFilters,
    runtimeFilterValues,
    setRuntimeFilterValues,
    runtimeFilterOps,
    setRuntimeFilterOps,
    savedFilterSets,
    setSavedFilterSets,
    showSaveFilterDialog,
    setShowSaveFilterDialog,
    showFilterManager,
    setShowFilterManager,
    editingSystemFilter,
    setEditingSystemFilter,
    editingFilterSet,
    setEditingFilterSet,
    getStandardFilters,
    getEffectiveFilters,
    getDefaultSystemFilters,
    requiredFiltersSatisfied,
    applyFiltersToQuery,
    addUserFilter,
    editFilter,
    removeFilter,
    clearAllFilters,
    saveLocalFilterSet,
    applySavedFilter,
    updateSavedFilterSets,
    updateSingleFilterSet,
    quoteValue,
    buildWhereFromFilters
  };
};

export type { ExtendedGridApi };
