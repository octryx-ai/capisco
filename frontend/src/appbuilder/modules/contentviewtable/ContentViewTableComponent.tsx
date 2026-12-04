import { renderContentViewTable } from './renderContentViewTable';
import { useContentViewData } from './useContentViewData';
import { useContentViewValueRendering } from './useContentViewValueRendering';
import { usePagePresentation } from '../../utils/usePagePresentation';
import { inheritVariable, resolveDetailStyle } from '../../utils/formatProfiles';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { parseRows, parseStyle } from './contentViewTablePresentation';
import { TableRow } from './types';
import { resolveI18n, substituteVars, substituteVarsInTitle } from '../../utils/textResolve';
import { surfaceColor, borderColor, isDarkMode } from '../../utils/surface';
// Import Lucide icons dynamically to support any icon
import { iconComponent } from '../../components/common/TitleIcon';
import { useAuth } from '../../../context/AuthContext';
import { usePageQuery } from '../../hooks/usePageData';
import { setAuthContext } from '../../services/MappingListService';

// Define a custom style record to ensure TypeScript doesn't complain
type StyleRecord = Record<string, string | number | undefined>;

export const ContentViewTableComponent: React.FC<ComponentRenderProps> = ({ component, editMode, onCopyComponent, onDeleteComponent, containerId }) => {
  const { t } = useTranslation();
  /** The named page query this tile reads, if it is bound to one. */
  const pageQuery = usePageQuery(component.properties?.queryName);
  const requiredQuery = usePageQuery(component.properties?.requiredQuery);
  const presentation = usePagePresentation();
  const [rows, setRows] = useState<TableRow[]>([]);
  const [rawStyle, setStyle] = useState(parseStyle(component.properties?.style));
  /**
   * Dark mode: the "dark" class on the root element changes without React
   * being involved, hence the observer.
   */
  const [dark, setDark] = useState(isDarkMode);
  useEffect(() => {
    const themeObserver = new MutationObserver(() => setDark(isDarkMode()));
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => themeObserver.disconnect();
  }, []);

  /**
   * Convert the surface colours once, centrally. Everything below that reads style.rowBackgroundColor and
   * friends thereby gets the dark equivalent in dark mode - without each of the dozen read sites having to
   * remember.
   */
  const style = useMemo(
    () => ({
      ...rawStyle,
      rowBackgroundColor: surfaceColor(rawStyle.rowBackgroundColor, dark) as string,
      rowAlternateBackgroundColor: surfaceColor(rawStyle.rowAlternateBackgroundColor, dark) as string,
      headerBackgroundColor: surfaceColor(rawStyle.headerBackgroundColor, dark) as string,
      borderColor: borderColor(rawStyle.borderColor, dark) as string,
      // Otherwise the header's text colour no longer suits the new background
      headerTextColor: dark ? undefined : rawStyle.headerTextColor
    }),
    [rawStyle, dark]
  );
  const [selectedData, setSelectedData] = useState<any>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<Record<string, boolean>>({});
  const [renderedValues, setRenderedValues] = useState<Record<string, React.ReactNode>>({});
  const authContext = useAuth();
  const getBackendUrl = authContext?.getBackendUrl;
  const getApiHeaders = authContext?.getApiHeaders;

  // --- Parameterised detail query (its own query per selection) ---
  const lastDetailQueryRef = useRef<string | null>(null);
  /**
   * The most recently received selection. The tile needs it again to reload -
   * the query depends on the values of the selected row.
   */
  const lastData = useRef<any>(null);

  const { applyIncomingData } = useContentViewData({
    component,
    setSelectedData,
    setStatusMessage,
    t,
    lastData,
    lastDetailQueryRef,
    getBackendUrl,
    getApiHeaders
  });

  /**
   * Reload the tile. Almost every tile is refreshable in practice - with records a colleague may be
   * changing in parallel, that is not a gimmick.
   */
  const reload = useCallback(() => {
    lastDetailQueryRef.current = null;
    applyIncomingData(lastData.current);
  }, [applyIncomingData]);

  /**
   * Download the tile as CSV. A form tile is label/value, so the file has exactly two columns - which is
   * what a user attaches to a ticket.
   */
  const downloadAsFile = useCallback(() => {
    const separator = component.properties?.exportSeparator || ';';
    const charset = component.properties?.exportCharset || 'UTF-8';
    const field = (value: string) => {
      const t = String(value ?? '');
      return /["\n\r]/.test(t) || t.includes(separator) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    const header = [field(resolveI18n(style.labelHeaderTitle, t) || 'Field'), field(resolveI18n(style.valueHeaderTitle, t) || 'Value')].join(separator);
    const csvRows = rows.map(r => [field(substituteVars(resolveI18n(r.label, t), selectedData)), field(cellValueAsText(r))].join(separator));
    const text = [header, ...csvRows].join('\r\n');

    // TextEncoder only speaks UTF-8, so single-byte character sets are mapped
    // to bytes here; a character missing in the set becomes '?'.
    let payload: BlobPart;
    if (charset === 'ISO-8859-1' || charset === 'windows-1252') {
      const bytes = new Uint8Array(text.length);
      for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        bytes[i] = c < 256 ? c : 63; // '?'
      }
      payload = bytes;
    } else if (charset === 'UTF-8-BOM') {
      payload = new Blob(['﻿', text]);
    } else {
      payload = text;
    }
    const blob = new Blob([payload], { type: `text/csv;charset=${charset.replace('-BOM', '')}` });
    const title = substituteVarsInTitle(resolveI18n(style.tableTitle, t) || 'export', selectedData);
    const name =
      (title
        .replace(/[^\w\s-]/g, '')
        .trim()
        .replace(/\s+/g, '_') || 'export') + '.csv';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [
    component.properties?.exportSeparator,
    component.properties?.exportCharset,
    rows,
    selectedData,
    style.tableTitle,
    style.labelHeaderTitle,
    style.valueHeaderTitle,
    t
  ]);

  useEffect(() => {
    if (typeof getBackendUrl === 'function' && typeof getApiHeaders === 'function') {
      setAuthContext(getBackendUrl, getApiHeaders);
    }
  }, [getBackendUrl, getApiHeaders]);

  // Parse component properties on mount and when they change
  useEffect(() => {
    setRows(
      parseRows(component.properties?.rows).map(row => ({ ...row, variables: row.variables.map(v => inheritVariable(v, presentation.formatProfiles || {})) }))
    );
    setStyle(
      resolveDetailStyle(
        component.properties?.style,
        component.properties?.styleProfile === 'theme' ? presentation.detailTableStyle : undefined,
        parseStyle(component.properties?.style)
      ) as any
    );
  }, [component.properties?.rows, component.properties?.style, component.properties?.styleProfile, presentation.formatProfiles, presentation.detailTableStyle]);

  /**
   * A tile bound to a NAMED PAGE QUERY takes its record from the query layer, not from a row selection.
   * Without this the tile stayed on "No data available" forever: the branch inside applyIncomingData that
   * reads the page query was only ever reached when a row had been selected or when the tile carried its
   * own detailQuery - so a summary tile that is meant to show the page's own figures never got its turn.
   */
  useEffect(() => {
    if (!component.properties?.queryName) return;
    if (!pageQuery.exists) {
      setSelectedData(null);
      setStatusMessage(t('workbench.bindingMissing', { defaultValue: 'The configured page query is unavailable.' }));
      return;
    }
    if (component.properties?.requiredQuery && (!requiredQuery.exists || requiredQuery.loading || requiredQuery.error || !requiredQuery.row)) {
      setSelectedData(null);
      setStatusMessage(
        requiredQuery.loading
          ? t('widget.loadingData', { defaultValue: 'Loading data...' })
          : requiredQuery.error || t('noDataMessage', { defaultValue: 'No data available' })
      );
      return;
    }
    if (pageQuery.loading) {
      setSelectedData(null);
      setStatusMessage(t('widget.loadingData', { defaultValue: 'Loading data...' }));
      return;
    }
    setSelectedData(pageQuery.error ? null : pageQuery.row);
    setStatusMessage(pageQuery.error ? pageQuery.error : pageQuery.row ? null : t('noDataMessage', { defaultValue: 'No data available' }));
  }, [
    component.properties?.queryName,
    pageQuery.exists,
    pageQuery.row,
    pageQuery.loading,
    pageQuery.error,
    component.properties?.requiredQuery,
    requiredQuery.exists,
    requiredQuery.loading,
    requiredQuery.error,
    requiredQuery.row,
    t
  ]);

  // Listen for data changes from the specified global variable
  useEffect(() => {
    // The record comes from the query layer (see above) - the selection watch
    // below would immediately overwrite it with "No data available".
    if (component.properties?.queryName) return;
    const listenSource = component.properties?.listenTo || 'capiscoSelectedRow';

    const checkForData = () => {
      const data = (window as any)[listenSource];
      if (data) {
        applyIncomingData(data);
      } else if (!editMode && component.properties?.dataset && component.properties?.detailQuery) {
        // Detail query driven by a page parameter (e.g. ${param.id} on a
        // detail page): run it even without a row selection. The dedupe guard
        // keeps it from being sent more than once.
        applyIncomingData({});
      } else if (editMode) {
        // In edit mode, use sample data
        setSelectedData({
          id_key: 'sample-key-0001',
          id_date: '2023-04-15',
          name: 'Sample Data',
          amount: 1250.75,
          status: 'Active',
          url: 'https://example.com/sample',
          currency: 'USD',
          country: 'USA',
          postal: '12345',
          address: '123 Main St'
        });
        setStatusMessage(null);
      } else {
        setSelectedData(null);
        setStatusMessage(t('noDataMessage', { defaultValue: 'No data available' }));
      }
    };

    // Check initially
    checkForData();

    // Set up an event listener for row selection events
    const handleRowSelection = (event: CustomEvent) => {
      if (event.detail && event.detail.data) {
        applyIncomingData(event.detail.data);
      }
    };

    document.addEventListener('row-selected', handleRowSelection as EventListener);

    // Check periodically for changes in the global variable
    const interval = setInterval(checkForData, 1000);

    return () => {
      document.removeEventListener('row-selected', handleRowSelection as EventListener);
      clearInterval(interval);
    };
  }, [component.properties?.listenTo, component.properties?.queryName, editMode, t, applyIncomingData]);

  // Formatting is asynchronous (reference lists). Never publish values from
  // an older selection after a new one or an empty state.
  useEffect(() => {
    let current = true;
    setRenderedValues({});
    if (!selectedData)
      return () => {
        current = false;
      };
    const renderAllValues = async () => {
      const entries = await Promise.all(rows.map(async row => [row.id, await renderValue(row)] as const));
      if (current) setRenderedValues(Object.fromEntries(entries));
    };
    void renderAllValues().catch(() => {
      if (current) {
        setRenderedValues({});
        setStatusMessage(t('workbench.formatFailed', { defaultValue: 'The field reference could not be loaded.' }));
      }
    });
    return () => {
      current = false;
    };
  }, [selectedData, rows]);

  /**
   * The displayed value as plain text, for the copy button. The display itself
   * is React (links, badges, icons); what somebody copies is the value, not
   * the markup.
   */
  const cellValueAsText = (row: TableRow): string => {
    const payload: any = selectedData || {};
    const parts = (row.variables || []).map(v => payload[v.name]).filter(w => w !== undefined && w !== null && String(w) !== '');
    if (parts.length === 0) return '';
    const s = row.concatenation?.separator ?? ' ';
    return parts.join(s).trim();
  };

  // Render a concatenated value with optional link and copy functionality
  const { renderConcatenatedValue, renderSingleValue } = useContentViewValueRendering({
    selectedData,
    setCopyStatus,
    t,
    copyStatus
  });

  // Render a value - either concatenated or single variable
  const renderValue = async (row: TableRow) => {
    // If the row has concatenation settings or multiple variables, render as concatenated
    if (row.variables.length > 1 || row.concatenation) {
      return await renderConcatenatedValue(row);
    }

    // Otherwise, render as single variable (backward compatibility)
    return await renderSingleValue(row);
  };

  const renderIcon = (iconName: string | undefined) => {
    const Icon = iconComponent(iconName);
    return Icon ? <Icon size={16} style={{ marginRight: '6px' }} /> : null;
  };

  // Apply row formatting with explicit style record

  // --- Multi-column grid ------------------------------------------------------
  return renderContentViewTable({
    style,
    rows,
    component,
    t,
    selectedData,
    reload,
    downloadAsFile,
    statusMessage,
    dark,
    renderIcon,
    renderedValues,
    cellValueAsText,
    setCopyStatus,
    copyStatus
  });
};

export type { StyleRecord };
