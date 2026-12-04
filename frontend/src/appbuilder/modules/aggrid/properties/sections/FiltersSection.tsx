import React from 'react';
import { useTranslation } from 'react-i18next';
import { resolveFilterFields } from '../../utils/filterFields';
import { getColumnType } from '../../shared/gridColumnDefinitions';
import { resolveI18n } from '../../../../utils/textResolve';
import { DefaultSystemFilters } from './filters/DefaultSystemFilters';
import { FilterEligibility } from './filters/FilterEligibility';
import { readList } from './filters/filterOperators';
import { StandardFilters } from './filters/StandardFilters';

interface FiltersSectionProps {
  component: any;
  containerId: string;
  onUpdateComponent: (id: string, containerId: string, updates: any) => void;
  columns: string[];
  columnConfigs: Record<string, any>;
  columnDataTypes: Record<string, string>;
}

/**
 * Filters of the grid in three groups: the filter bar and its fields, the
 * filters users fill in, and the defaults applied when the page opens.
 */
export const FiltersSection: React.FC<FiltersSectionProps> = ({
  component, containerId, onUpdateComponent, columns, columnConfigs, columnDataTypes
}) => {
  const { t } = useTranslation();
  const columnLabel = (field: string) => resolveI18n(columnConfigs[field]?.title || field, t);
  const typeOf = (column: string) => getColumnType(column, columnConfigs, columnDataTypes);
  const filters = readList(component.properties?.filters);
  const sourceFields = [...new Set([...columns, ...Object.keys(columnConfigs), ...filters.map((f: any) => f.column)])];
  const filterableColumns = resolveFilterFields({ columns: sourceFields, columnConfigs, filters, filterableFields: component.properties?.filterableFields });
  const scope = { component, containerId, onUpdateComponent, columnConfigs, columnLabel };

  return <>
    <FilterEligibility {...scope} sourceFields={sourceFields} filterableColumns={filterableColumns} />
    <StandardFilters {...scope} filterableColumns={filterableColumns} typeOf={typeOf} />
    <DefaultSystemFilters {...scope} filterableColumns={filterableColumns} typeOf={typeOf} />
  </>;
};
