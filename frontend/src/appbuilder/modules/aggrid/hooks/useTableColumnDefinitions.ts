import { configureColumnLink } from './configureColumnLink';
import type { usePagePresentation } from '../../../utils/usePagePresentation';
import { inheritFormat } from '../../../utils/formatProfiles';
import { BooleanFilter } from '../components/BooleanFilter';
import { ValuesFilter } from '../components/ValuesFilter';
import { chooseFilter } from '../utils/valuesFilter';
import React, { useCallback } from 'react';
import { ColDef } from 'ag-grid-community';
import { ColumnConfig, ExtendedColDef, ValueMapping, ColorStop } from '../shared/types';
import i18next from 'i18next';
import { resolveI18n } from '../../../utils/textResolve';
import { fieldLabel } from '../../../utils/fieldLabels';
import { getColumnType } from '../shared/gridColumnDefinitions';
import { ActionSettings } from './useComponentConfig';
import { columnHiddenForView, columnIsInternal, columnLayoutState } from '../shared/columnAudience';
import { columnSizing } from '../shared/columnSizing';
import type { ComponentLike } from './useTableColumns';
import type { ObjectLinkTarget } from '../../../../components/Objects/objectTypes';

interface UseTableColumnDefinitionsOptions {
  getColumnConfigs: () => Record<string, ColumnConfig>;
  getActionSettings: () => ActionSettings;
  component: ComponentLike;
  presentation: ReturnType<typeof usePagePresentation>;
  columnDataTypes: Record<string, string>;
  columnLabels: Readonly<Record<string, string>>;
  editMode: boolean;
  currentLayout: any;
  formatValue: (params: any) => string;
  recurringColumns: ReadonlySet<string>;
  navigateRef: React.MutableRefObject<(to: string) => void>;
  language: string;
  /** Columns holding object keys, linked to the object page when the grid opted in. */
  objectLinks?: Record<string, ObjectLinkTarget>;
}

export function useTableColumnDefinitions({
  getColumnConfigs,
  getActionSettings,
  component,
  presentation,
  columnDataTypes,
  columnLabels,
  editMode,
  currentLayout,
  formatValue,
  recurringColumns,
  navigateRef,
  language,
  objectLinks
}: UseTableColumnDefinitionsOptions) {
  const createColumnDefs = useCallback(
    (columnList: string[], data: any[]): ColDef[] => {
      const columnConfigs = getColumnConfigs();
      const actionSettings = getActionSettings();

      // Explicit editor order takes precedence over object insertion order. Keep sparse/older configurations
      // working and retain result-only fields for selection context.
      let preferred: string[] = [];
      try {
        const raw = component.properties?.columnOrder;
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (Array.isArray(parsed)) preferred = parsed.filter((id): id is string => typeof id === 'string');
      } catch {
        /* Invalid saved order falls back to configuration order. */
      }
      const configOrder = [...new Set([...preferred, ...Object.keys(columnConfigs)])];
      if (configOrder.length > 0) {
        const position = new Map(configOrder.map((key, index) => [key, index]));
        columnList = [...columnList].sort((a, b) => {
          const ia = position.has(a) ? (position.get(a) as number) : configOrder.length + columnList.indexOf(a);
          const ib = position.has(b) ? (position.get(b) as number) : configOrder.length + columnList.indexOf(b);
          return ia - ib;
        });
      }

      const colDefs: ColDef[] = [];

      if (actionSettings.showRowSelector) {
        colDefs.push({
          field: '__rowSelector__',
          headerName: '',
          width: Math.max(32, Math.min(96, Number(component.properties?.rowSelectorWidth) || 50)),
          minWidth: 32,
          maxWidth: 96,
          flex: 0,
          suppressSizeToFit: true,
          pinned: actionSettings.stickyRowSelector ? 'left' : false,
          sortable: false,
          filter: false,
          resizable: false,
          checkboxSelection: true,
          headerCheckboxSelection: true
        });
      }

      if (actionSettings.showCheckbox) {
        colDefs.push({
          field: '__checkbox__',
          headerName: '',
          width: Math.max(32, Math.min(96, Number(component.properties?.checkboxWidth) || 60)),
          minWidth: 32,
          maxWidth: 96,
          flex: 0,
          suppressSizeToFit: true,
          pinned: actionSettings.stickyCheckbox ? 'left' : false,
          sortable: false,
          filter: false,
          resizable: false,
          cellRenderer: 'CheckboxRenderer'
        });
      }

      columnList.forEach(column => {
        const config = inheritFormat(columnConfigs[column] || { field: column }, presentation.formatProfiles || {}) as ColumnConfig;
        const columnType = getColumnType(column, { ...columnConfigs, [column]: config }, columnDataTypes);

        const widthProps: Partial<ExtendedColDef> = columnSizing(config);

        const colDef: ExtendedColDef = {
          field: column,
          // Without a configured title the column name gets a readable, translated label (field.<name>).
          headerName: resolveI18n(config.title, i18next.t.bind(i18next) as any) || columnLabels?.[column] || fieldLabel(column, i18next.t.bind(i18next) as any),
          headerClass: 'text-left',
          sortable: config.sortable !== false && component.properties?.enableSorting !== 'false',
          filter: config.filterable !== false && component.properties?.enableFilter !== 'false',
          resizable: component.properties?.enableColumnResize !== 'false',
          // Columns can be tied to roles. In edit mode they stay visible,
          // otherwise they could not be configured at all.
          hide: editMode ? config.hidden === true : columnHiddenForView(column, columnConfigs, currentLayout),
          lockVisible: !editMode && (columnIsInternal(column, columnConfigs) || !Object.prototype.hasOwnProperty.call(columnConfigs, column)),
          pinned: config.sticky ? 'left' : false,
          ...widthProps,
          valueFormatter: params => formatValue(params)
        };

        // Configured cell alignment (e.g. amounts right-aligned).
        if (config.align === 'right' || config.align === 'center') {
          colDef.cellStyle = { ...(colDef.cellStyle as any), textAlign: config.align };
          colDef.headerClass = config.align === 'right' ? 'ag-right-aligned-header' : colDef.headerClass;
        }

        const userParams: ExtendedColDef['userProvidedParams'] = {};

        const applyValueMappings = (mappings?: ValueMapping[]) => {
          if (Array.isArray(mappings) && mappings.length) {
            userParams.valueMappings = mappings;
          }
        };

        switch (config.useCustomRenderer) {
          case 'progress':
            colDef.cellRenderer = 'ProgressRenderer';
            {
              const progressStartColor = config.progressStartColor || config.colorRange?.startColor;
              const progressEndColor = config.progressEndColor || config.colorRange?.endColor;
              const progressMin = config.colorRange?.min;
              const progressMax = config.colorRange?.max;

              if (progressStartColor) {
                userParams.progressStartColor = progressStartColor;
              }
              if (progressEndColor) {
                userParams.progressEndColor = progressEndColor;
              }

              const parsedMin = progressMin !== undefined ? parseFloat(progressMin) : NaN;
              const parsedMax = progressMax !== undefined ? parseFloat(progressMax) : NaN;

              if (!Number.isNaN(parsedMin)) {
                userParams.progressMin = parsedMin;
              }
              if (!Number.isNaN(parsedMax)) {
                userParams.progressMax = parsedMax;
              }
            }
            break;
          case 'colorScale':
            colDef.cellRenderer = 'ColorScaleRenderer';
            {
              let stops: ColorStop[] | undefined = config.colorStops;
              if ((!stops || stops.length === 0) && config.colorRange) {
                stops = [
                  { value: String(config.colorRange.min ?? '0'), color: config.colorRange.startColor || '#1c7a52' },
                  { value: String(config.colorRange.max ?? '100'), color: config.colorRange.endColor || '#c02f2f' }
                ];
              }
              if (Array.isArray(stops) && stops.length) {
                userParams.colorStops = stops;
              }

              // Configurable lower/upper bound: the stops are stretched onto
              // this range (e.g. -20 to 40 instead of a fixed 0/50/100).
              const scaleMin = config.colorScaleMin !== undefined ? parseFloat(config.colorScaleMin) : NaN;
              const scaleMax = config.colorScaleMax !== undefined ? parseFloat(config.colorScaleMax) : NaN;
              if (!Number.isNaN(scaleMin)) {
                userParams.colorScaleMin = scaleMin;
              }
              if (!Number.isNaN(scaleMax)) {
                userParams.colorScaleMax = scaleMax;
              }
              const decimals = config.decimals != null && String(config.decimals) !== '' ? Number(config.decimals) : NaN;
              if (Number.isInteger(decimals) && decimals >= 0) userParams.decimals = Math.min(decimals, 10);
              if (config.numberLocale) userParams.numberLocale = config.numberLocale;
            }
            break;
          case 'badge':
            colDef.cellRenderer = 'BadgeRenderer';
            if (config.badgeBgColor) {
              userParams.badgeBgColor = config.badgeBgColor;
            }
            if (config.badgeTextColor) {
              userParams.badgeTextColor = config.badgeTextColor;
            }
            break;
          case 'flag':
            colDef.cellRenderer = 'FlagRenderer';
            break;
          case 'button':
            colDef.cellRenderer = 'ButtonRenderer';
            break;
          case 'icon':
            colDef.cellRenderer = 'IconRenderer';
            break;
          case 'mapping':
            colDef.cellRenderer = 'ValueMappingRenderer';
            applyValueMappings(config.valueMappings);
            break;
          case 'mapping-list':
            colDef.cellRenderer = 'ValueMappingRenderer';
            applyValueMappings(config.valueMappings);
            break;
          // Tenant id: the column carries a number, the name is displayed. The
          // names come from the tenant register, not from a mapping list copied
          // out by hand.
          case 'tenant':
            colDef.cellRenderer = 'TenantRenderer';
            break;
          default:
            break;
        }

        if (!colDef.cellRenderer) {
          applyValueMappings(config.valueMappings);
          if (userParams.valueMappings) {
            colDef.cellRenderer = 'ValueMappingRenderer';
          }
        }

        // Server-side mapping list (country, currency, ...) by reference rather than embedded. It is ALWAYS
        // passed through, also when the 'mapping' branch above has set the cellRenderer.
        if (config.mappingListId) {
          (userParams as any).mappingListId = config.mappingListId;
          if (!colDef.cellRenderer) {
            colDef.cellRenderer = 'ValueMappingRenderer';
          }
        }

        if (config.referencePresentation) {
          Object.assign(userParams, {
            referencePresentation: config.referencePresentation,
            referenceLabel: config.referenceLabel,
            referenceLookup: config.referenceLookup,
            mappingPrecedence: config.mappingPrecedence
          });
          colDef.cellRenderer = 'ValueMappingRenderer';
        }

        // Cell template: "${sourceValue} | ${displayValue}" or similar.
        if (config.displayFormat) {
          userParams.displayFormat = config.displayFormat;
        }

        // Multi-value cells: by default ONE line, with the full content as a
        // list in the tooltip. Only with wrapText are the entries shown one
        // below the other inside the cell (row height grows with them).
        if (config.multiValueSeparator) {
          if (config.wrapText) {
            userParams.multiValueSeparator = config.multiValueSeparator;
            colDef.autoHeight = true;
          } else {
            const separator = config.multiValueSeparator;
            colDef.tooltipValueGetter = (p: any) => {
              const v = p.value == null ? '' : String(p.value);
              return v
                ? v
                    .split(separator)
                    .map((part: string) => '\u25aa ' + part.trim())
                    .join('\n')
                : '';
            };
          }
        }

        // Wrap inside the cell, with the row height growing along
        if (config.wrapText) {
          userParams.wrapText = true;
          colDef.wrapText = true;
          colDef.autoHeight = true;
        }

        // A template or separator needs a renderer - without a mapping list
        // there would otherwise be nobody to apply them.
        if ((config.displayFormat || (config.multiValueSeparator && config.wrapText)) && !colDef.cellRenderer) {
          colDef.cellRenderer = 'ValueMappingRenderer';
        }

        // Free text (generated reports, notes) in the viewer's language - a column with its own renderer keeps it.
        if (config.translate === true && !colDef.cellRenderer) {
          colDef.cellRenderer = 'TranslatedTextRenderer';
        }

        if (userParams && Object.keys(userParams).length > 0) {
          colDef.userProvidedParams = {
            ...(colDef.userProvidedParams || {}),
            ...userParams
          };
        }

        if (colDef.filter) {
          // Which filter: the column setting, else the value list for mapped,
          // categorical and recurring columns, else by type (valuesFilter.ts).
          const kind = chooseFilter(config, columnType, recurringColumns?.has(column) === true);
          const filterFamily = kind === 'date' ? (columnType === 'datetime' || columnType === 'timestamp' ? columnType : 'date') : kind;
          switch (filterFamily) {
            case 'date':
              colDef.filter = 'agDateColumnFilter';
              colDef.filterParams = {
                comparator: (filterLocalDateAtMidnight: Date, cellValue: string) => {
                  if (!cellValue) return -1;

                  try {
                    const cellDate = new Date(cellValue);
                    if (Number.isNaN(cellDate.getTime())) return -1;

                    const cellDateWithoutTime = new Date(cellDate.getFullYear(), cellDate.getMonth(), cellDate.getDate());

                    if (cellDateWithoutTime < filterLocalDateAtMidnight) return -1;
                    if (cellDateWithoutTime > filterLocalDateAtMidnight) return 1;
                    return 0;
                  } catch (error) {
                    return -1;
                  }
                },
                maxNumConditions: 5,
                numAlwaysVisibleConditions: 1
              };
              break;
            case 'datetime':
            case 'timestamp':
              colDef.filter = 'agDateColumnFilter';
              colDef.cellDataType = 'dateTime';
              colDef.filterParams = {
                includeTime: true,
                browserDatePicker: true,
                maxNumConditions: 5,
                numAlwaysVisibleConditions: 1
              };
              colDef.valueFormatter = (params: any) => {
                if (config.dateFormat) return formatValue(params);
                if (!params.value) return '';
                try {
                  let date;
                  if (params.value instanceof Date) {
                    date = params.value;
                  } else if (typeof params.value === 'string') {
                    date = new Date(params.value);
                  } else if (typeof params.value === 'object') {
                    const dateStr = params.value.toString();
                    date = new Date(dateStr);
                  } else {
                    date = new Date(params.value);
                  }

                  if (Number.isNaN(date.getTime())) {
                    return String(params.value);
                  }

                  return date.toISOString().replace(/[TZ]/g, ' ').trim().slice(0, -4);
                } catch (error) {
                  return String(params.value);
                }
              };
              break;
            case 'number':
              colDef.filter = 'agNumberColumnFilter';
              colDef.filterParams = {
                maxNumConditions: 5,
                numAlwaysVisibleConditions: 1
              };
              break;
            case 'boolean':
              // Community grid: the Set filter is Enterprise-only; same model shape.
              colDef.filter = BooleanFilter;
              break;
            case 'values':
              // Tick values instead of typing them; same model shape as the
              // Set filter, so the server translation applies unchanged.
              colDef.filter = ValuesFilter;
              colDef.filterParams = {
                valuesFilter: { valueMappings: config.valueMappings, mappingListId: config.mappingListId }
              };
              break;
            default:
              colDef.filter = 'agTextColumnFilter';
              colDef.filterParams = {
                maxNumConditions: 5,
                numAlwaysVisibleConditions: 1
              };
              break;
          }
        }

        configureColumnLink({ config, formatValue, component, column, colDef, navigateRef, objectLink: objectLinks?.[column] });

        colDefs.push(colDef);
      });

      if (!editMode && currentLayout) {
        const byId = new Map(colDefs.map(def => [def.colId || def.field, def]));
        // React receives the same state as the imperative restore. A later
        // columnDefs update must not reset personal order or fixed widths.
        return columnLayoutState(currentLayout, colDefs, columnConfigs).map(state => ({ ...byId.get(state.colId), ...state }) as ColDef);
      }
      return colDefs;
    },
    [
      component.properties,
      columnDataTypes,
      getActionSettings,
      getColumnConfigs,
      formatValue,
      language,
      presentation.formatProfiles,
      currentLayout,
      editMode,
      recurringColumns,
      columnLabels,
      objectLinks
    ]
  );

  const createFilteredColumnDefs = useCallback(
    (allColumns: string[], data: any[]): ColDef[] => {
      // Create column definitions for ALL columns, but mark hidden ones as hide: true
      return createColumnDefs(allColumns, data);
    },
    [createColumnDefs]
  );

  return {
    createFilteredColumnDefs,
    createColumnDefs
  };
}
