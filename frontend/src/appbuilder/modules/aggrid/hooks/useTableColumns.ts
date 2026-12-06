import { useTableColumnDefinitions } from './useTableColumnDefinitions';
import { useDatabaseColumns } from './useDatabaseColumns';
import { useOptionalNavigate } from '../../../hooks/useOptionalNavigate';
import { usePagePresentation } from '../../../utils/usePagePresentation';
import { inheritFormat } from '../../../utils/formatProfiles';
import { useTranslation } from 'react-i18next';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { ColDef, ColumnState } from 'ag-grid-community';
import { ColumnConfig } from '../shared/types';
import i18next from 'i18next';
import { ActionSettings } from './useComponentConfig';
import { formatGridDatePattern, localeDatePattern } from '../../../utils/dateFormat';
import { currencyAmountText } from '../../../utils/currencyAmount';
import { uiLocale } from '../../../../utils/intlLocale';
import { useObjectLinkTargets } from './useObjectLinkTargets';

interface ComponentLike {
  properties?: Record<string, any>;
  dataSource?: string;
  id?: number | string;
}

interface UseTableColumnsParams {
  component: ComponentLike;
  editMode: boolean;
  columns: string[];
  setColumns: React.Dispatch<React.SetStateAction<string[]>>;
  setColumnDefs: React.Dispatch<React.SetStateAction<ColDef[]>>;
  columnDataTypes: Record<string, string>;
  currentLayout: any | null;
  getColumnConfigs: () => Record<string, ColumnConfig>;
  getActionSettings: () => ActionSettings;
  setError: (value: string | null) => void;
  getCurrentColumnState?: () => ColumnState[];
  /**
   * Columns the loaded rows showed to hold few recurring values - they get
   * the value-list filter on "Auto" (utils/valuesFilter.chooseFilter).
   */
  recurringColumns?: ReadonlySet<string>;
  /**
   * Column labels the data brings (a chart page query's answer: metric and field labels). Used as the header of
   * a column without a configured title, before the generic field label.
   */
  columnLabels?: Readonly<Record<string, string>>;
}

export interface UseTableColumnsResult {
  formatProfileSignature: string;
  formatValue: (params: any) => string;
  createColumnDefs: (columns: string[], data: any[]) => ColDef[];
  createFilteredColumnDefs: (allColumns: string[], data: any[]) => ColDef[];
  buildQueryWithVisibleColumns: (baseQuery: string) => string;
  loadColumnsFromDatabase: () => Promise<string[]>;
  loadColumns: () => Promise<void>;
}

export const useTableColumns = ({
  component,
  editMode,
  columns,
  setColumns,
  setColumnDefs,
  columnDataTypes,
  currentLayout,
  getColumnConfigs,
  getActionSettings,
  setError,
  getCurrentColumnState,
  recurringColumns,
  columnLabels
}: UseTableColumnsParams): UseTableColumnsResult => {
  const { i18n } = useTranslation();
  const presentation = usePagePresentation();
  const navigate = useOptionalNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const language = i18n?.resolvedLanguage || i18n?.language;
  const columnSourceKey = JSON.stringify([
    component.dataSource,
    (component as any).dataset,
    component.properties?.query,
    component.properties?.queryName,
    component.properties?.columnConfigs,
    component.properties?.columnOrder,
    editMode
  ]);
  const latestColumnSource = useRef(columnSourceKey);
  latestColumnSource.current = columnSourceKey;

  // Parsed once per configuration, not once per cell: formatValue is every
  // column's valueFormatter, and getColumnConfigs() parses the whole
  // columnConfigs JSON on each call (on a wide page ~70 columns,
  // for every painted cell). Read-only here, so sharing the object is safe.
  const formatConfigs = useMemo(
    () => Object.fromEntries(Object.entries(getColumnConfigs()).map(([key, local]) => [key, inheritFormat(local, presentation.formatProfiles || {})])),
    [getColumnConfigs, presentation.formatProfiles]
  );

  // Column definitions may outlive the asynchronous profile load. Keep their
  // formatter live instead of closing over the initial empty profile set.
  const formattingRef = useRef({ configs: formatConfigs, types: columnDataTypes });
  useLayoutEffect(() => {
    formattingRef.current = { configs: formatConfigs, types: columnDataTypes };
  }, [formatConfigs, columnDataTypes]);
  const formatProfileSignature = useMemo(() => {
    const ids = Array.from(
      new Set(
        Object.values(getColumnConfigs())
          .map(c => c.formatProfileId)
          .filter(Boolean)
      )
    ).sort();
    return JSON.stringify(ids.map(id => [id, presentation.formatProfiles?.[id]]));
  }, [getColumnConfigs, presentation.formatProfiles]);

  const formatValue = useCallback((params: any): string => {
    const { value } = params;
    if (value == null) return '';

    const configs = formattingRef.current.configs;
    const columnId = params?.column?.colId ?? params?.colDef?.field;
    const config = (columnId ? configs[columnId] : undefined) as ColumnConfig | undefined;
    // Same order as getColumnType (shared/utils): explicit format, then the stored type, then the type
    // detected from the data. The detected type was missing here - the filters knew it, the rendering did
    // not.
    const format = config?.format ?? config?.dataType ?? (columnId ? formattingRef.current.types[columnId] : undefined) ?? 'string';

    // Configured decimals apply to every numeric format (0 -> "0.00").
    const decimals = config?.decimals != null && String(config.decimals) !== '' ? Number(config.decimals) : undefined;

    switch (format) {
      case 'number': {
        if (config?.numberPrecision === 'currency') return currencyAmountText(value, config, params.data, i18next.resolvedLanguage || i18next.language || 'en');
        const num = typeof value === 'number' ? value : Number(value);
        if (!Number.isFinite(num)) return String(value);
        if (config?.numberLocale)
          return new Intl.NumberFormat(config.numberLocale, {
            ...(decimals != null ? { minimumFractionDigits: decimals, maximumFractionDigits: decimals } : {})
          }).format(num);
        if (decimals != null) {
          return num.toFixed(decimals);
        }
        return typeof value === 'number' ? value.toLocaleString() : String(value);
      }
      case 'currency': {
        if (config?.numberPrecision === 'currency') return currencyAmountText(value, config, params.data, i18next.resolvedLanguage || i18next.language || 'en');
        const num = typeof value === 'number' ? value : Number(value);
        if (!Number.isFinite(num)) return String(value);
        // Formatted for the UI language; the currency is never assumed - without a configured code it is a number.
        const digits = decimals != null ? { minimumFractionDigits: decimals, maximumFractionDigits: decimals } : {};
        return config?.currencyCode
          ? new Intl.NumberFormat(config?.numberLocale || uiLocale(), { style: 'currency', currency: config.currencyCode, ...digits }).format(num)
          : new Intl.NumberFormat(config?.numberLocale || uiLocale(), { minimumFractionDigits: decimals ?? 2, maximumFractionDigits: decimals ?? 2 }).format(
              num
            );
      }
      case 'date':
        return formatGridDatePattern(value, config?.dateFormat || localeDatePattern('date'), config?.timeZone, config?.showTimeZone !== false);
      case 'timestamp':
        return formatGridDatePattern(value, config?.dateFormat || localeDatePattern('timestamp'), config?.timeZone, config?.showTimeZone !== false);
      case 'datetime':
        return formatGridDatePattern(value, config?.dateFormat || localeDatePattern('datetime'), config?.timeZone, config?.showTimeZone !== false);
      case 'percent':
        return typeof value === 'number'
          ? new Intl.NumberFormat(uiLocale(), { style: 'percent', maximumFractionDigits: 2 }).format(value / 100)
          : String(value);
      default:
        return String(value);
    }
    // columnDataTypes belongs here: without the dependency the callback keeps
    // the empty first detection and the columns would stay text.
  }, []);

  const objectLinks = useObjectLinkTargets(String(component.properties?.objectLinks) === 'true', (component as any).dataset);
  const { createFilteredColumnDefs, createColumnDefs } = useTableColumnDefinitions({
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
  });

  // A saved view controls presentation, not the query's data contract. Hidden fields can still supply
  // navigation, selection context, filters and actions.
  const buildQueryWithVisibleColumns = useCallback((baseQuery: string): string => baseQuery, []);

  const { loadColumnsFromDatabase, loadColumns } = useDatabaseColumns({
    component,
    latestColumnSource,
    columnSourceKey,
    editMode,
    setColumns,
    setColumnDefs,
    createFilteredColumnDefs,
    setError
  });

  const definitionSchema = JSON.stringify([columns, currentLayout, component.properties, editMode, objectLinks]);
  const previousDefinitionInputs = useRef<{ signature: string; schema: string; language: string | undefined } | null>(null);
  useEffect(() => {
    const previous = previousDefinitionInputs.current;
    previousDefinitionInputs.current = { signature: formatProfileSignature, schema: definitionSchema, language };
    if (!columns.length) return;
    let next = createFilteredColumnDefs(columns, []);
    const presentationOnly =
      previous && (previous.signature !== formatProfileSignature || previous.language !== language) && previous.schema === definitionSchema;
    if (presentationOnly && getCurrentColumnState) {
      const state = getCurrentColumnState();
      const byId = new Map(state.map((column, index) => [column.colId, { column, index }]));
      const stateKeys = ['width', 'flex', 'sort', 'sortIndex', 'hide', 'pinned', 'rowGroup', 'rowGroupIndex', 'pivot', 'pivotIndex', 'aggFunc'] as const;
      next = next
        .map(def => {
          const current = byId.get(def.colId || def.field);
          if (!current) return def;
          return { ...def, ...Object.fromEntries(stateKeys.filter(key => current.column[key] !== undefined).map(key => [key, current.column[key]])) };
        })
        .sort((a, b) => (byId.get(a.colId || a.field)?.index ?? state.length) - (byId.get(b.colId || b.field)?.index ?? state.length));
    }
    setColumnDefs(next);
  }, [columns, currentLayout, createFilteredColumnDefs, setColumnDefs, formatProfileSignature, definitionSchema, getCurrentColumnState, language]);

  return {
    formatProfileSignature,
    formatValue,
    createColumnDefs,
    createFilteredColumnDefs,
    buildQueryWithVisibleColumns,
    loadColumnsFromDatabase,
    loadColumns
  };
};

export type { ComponentLike };
