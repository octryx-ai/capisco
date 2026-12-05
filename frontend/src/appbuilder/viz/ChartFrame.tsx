import React, { useContext, useMemo, useState } from 'react';
import { ChartNotesContext } from './chartNotes';
import { useTranslation } from 'react-i18next';
import { TitleIcon } from '../components/common/TitleIcon';
import { Table2, BarChart3, AlertTriangle, Info } from 'lucide-react';
import { useAppBuilderStore } from '../store';
import { MARKS, VizTheme } from './theme';
import { applyFormat, tabularNums } from './format';
import { translate } from '../utils/translate';

/**
 * Frame for every chart widget so the rules are not reinvented: ink-token titles, a legend from two series on, a table
 * view as an equal twin (also the relief for low-contrast colours). While reloading the previous rendering stays
 * dimmed, and the height includes the axis labels so no inner scrollbar appears.
 */

export interface LegendEntry {
  label: string;
  color: string;
  /** Optional figure shown next to the name. */
  value?: string;
  /**
   * Optional: makes the entry a toggle button (e.g. hide/show a series or a
   * node type). Without it the entry stays a plain, non-interactive label.
   */
  onToggle?: () => void;
  /** Toggle state: true = switched off (drawn struck through and dimmed). */
  off?: boolean;
  /** Tooltip of the toggle button. */
  toggleTitle?: string;
}

export interface TableColumn {
  key: string;
  label: string;
  format?: string;
  align?: 'left' | 'right';
}

interface Props {
  theme: VizTheme;
  title?: string;
  /** Icon name before the title - the same setting as on tile and table. */
  titleIcon?: string;
  titleIconColor?: string;
  /** Author-written caption under the title, always shown. */
  subtitle?: string;
  /** Automatic caption (counts, totals): a line only with showSummary, otherwise the title's tooltip. */
  summary?: string;
  showSummary?: boolean;
  legend?: LegendEntry[];
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyText?: string;
  /** Table twin: columns and rows of the displayed data. */
  tableColumns?: TableColumn[];
  tableRows?: any[];
  /** Notice when the rendering was truncated (never truncate silently). */
  truncatedNote?: string;
  /**
   * Optional header controls before the table toggle (the chart's export menu,
   * a zoom reset). Absent = the header looks exactly as before.
   */
  actions?: React.ReactNode;
  /** Icon-only subtle table toggle for narrow KPI tiles so the title keeps full width. */
  compactTableToggle?: boolean;
  children: React.ReactNode;
}

export const ChartFrame: React.FC<Props> = ({
  theme,
  title,
  titleIcon,
  titleIconColor,
  subtitle,
  summary,
  showSummary = false,
  legend,
  loading,
  error,
  empty,
  emptyText,
  tableColumns,
  tableRows,
  truncatedNote,
  actions,
  compactTableToggle = false,
  children
}) => {
  const { t } = useTranslation();
  const [showTable, setShowTable] = useState(false);
  const hasTable = !!(tableColumns && tableColumns.length > 0 && tableRows);
  const caption = [subtitle?.trim(), showSummary ? summary : ''].filter(Boolean).join(' · ');
  // Notes switched off move into the title tooltip; without a title they keep their line.
  const notesLine = useContext(ChartNotesContext) || !title;
  const titleTip = [!showSummary && summary ? summary : '', !notesLine && truncatedNote ? truncatedNote : ''].filter(Boolean).join(' · ') || undefined;

  // A legend only from two series on - a single series needs no box
  const legendEntries = useMemo(() => (legend && legend.length > 1 ? legend : []), [legend]);
  // Configuration problems are the author's business: red in the editor,
  // a calm notice for the people who only use the page.
  const authoring = useAppBuilderStore(state => state.mode === 'edit' || state.mode === 'split');
  const configError = !!error && isConfigError(error);

  return (
    <div
      aria-busy={Boolean(loading)}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
        background: theme.surface,
        color: theme.ink.primary,
        fontFamily: MARKS.fontFamily
      }}
    >
      {(title || caption || hasTable || actions) && (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: compactTableToggle ? '0 0 6px' : '2px 2px 8px' }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            {title && (
              <div
                style={{
                  fontSize: compactTableToggle ? '12px' : '13px',
                  fontWeight: 600,
                  color: theme.ink.primary,
                  lineHeight: 1.3,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                <TitleIcon name={titleIcon} color={titleIconColor || theme.ink.primary} size={13} />
                <span title={titleTip} style={{ minWidth: 0, overflowWrap: 'break-word' }}>
                  {title}
                </span>
              </div>
            )}
            {caption && <div style={{ fontSize: '11px', lineHeight: 1.35, color: theme.ink.muted, marginTop: 2 }}>{caption}</div>}
          </div>
          {actions && <div style={{ marginLeft: 'auto', flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}>{actions}</div>}
          {hasTable && (
            <button
              type="button"
              onClick={() => setShowTable(v => !v)}
              title={showTable ? translate('widget.showChart', 'Show the chart') : translate('widget.showValuesAsTable', 'Show the values as a table')}
              aria-label={
                compactTableToggle
                  ? showTable
                    ? translate('widget.showChart', 'Show the chart')
                    : translate('widget.showValuesAsTable', 'Show the values as a table')
                  : undefined
              }
              style={{
                marginLeft: actions ? undefined : 'auto',
                flexShrink: 0,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                minHeight: compactTableToggle ? 24 : MARKS.hitTarget,
                padding: compactTableToggle ? '4px 5px' : '4px 8px',
                fontSize: '11px',
                color: compactTableToggle ? theme.ink.muted : theme.ink.secondary,
                background: 'transparent',
                border: compactTableToggle ? '1px solid transparent' : `1px solid ${theme.grid}`,
                borderRadius: 'var(--apb-radius-sm)',
                cursor: 'pointer'
              }}
            >
              {showTable ? <BarChart3 size={13} /> : <Table2 size={13} />}
              {!compactTableToggle && (showTable ? t('palette.type.chart', { defaultValue: 'Chart' }) : t('datasetAccess.table', { defaultValue: 'Table' }))}
            </button>
          )}
        </div>
      )}

      {legendEntries.length > 0 && !showTable && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, padding: '0 2px 8px' }}>
          {legendEntries.map(e => {
            const body = (
              <>
                <span style={{ width: 10, height: 10, borderRadius: 'var(--apb-radius-sm)', background: e.color, flex: '0 0 auto' }} />
                {e.off ? <span style={{ textDecoration: 'line-through' }}>{e.label}</span> : e.label}
                {e.value !== undefined && <span style={{ color: theme.ink.muted, ...tabularNums }}>{e.value}</span>}
              </>
            );
            const entryStyle: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '11px', color: theme.ink.secondary };
            return e.onToggle ? (
              <button
                key={e.label}
                type="button"
                aria-pressed={!e.off}
                title={e.toggleTitle}
                onClick={e.onToggle}
                style={{
                  ...entryStyle,
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  opacity: e.off ? 0.45 : 1,
                  fontFamily: 'inherit'
                }}
              >
                {body}
              </button>
            ) : (
              <span key={e.label} style={entryStyle}>
                {body}
              </span>
            );
          })}
        </div>
      )}

      {error && authoring ? (
        <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', fontSize: '12px', color: theme.status.critical }}>
          <AlertTriangle size={14} /> {error}
        </div>
      ) : error ? (
        <div
          role="status"
          title={configError ? undefined : error}
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            padding: '12px',
            fontSize: '12px',
            color: theme.ink.muted,
            textAlign: 'center'
          }}
        >
          <Info size={16} aria-hidden="true" />
          <span>
            {configError
              ? translate('widget.notSetUp', 'This widget is not set up yet.')
              : isMissingProviderError(error)
                ? 'Live metrics connector is not connected in this environment.'
                : translate('widget.dataUnavailable', 'The data could not be loaded.')}
          </span>
        </div>
      ) : showTable && hasTable ? (
        <TableTwin theme={theme} columns={tableColumns!} rows={tableRows!} />
      ) : loading && empty ? (
        <div role="status" style={{ padding: '12px', fontSize: '12px', color: theme.ink.muted }}>
          {translate('common.loading', 'Loading…')}
        </div>
      ) : empty && !authoring && emptyText && isConfigError(emptyText) ? (
        <div
          role="status"
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            padding: '12px',
            fontSize: '12px',
            color: theme.ink.muted,
            textAlign: 'center'
          }}
        >
          <Info size={16} aria-hidden="true" />
          <span>{translate('widget.notSetUp', 'This widget is not set up yet.')}</span>
        </div>
      ) : empty ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', color: theme.ink.muted }}>
          {emptyText || translate('widget.noData', 'No data')}
        </div>
      ) : (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            // While reloading, hold the previous state and only dim it
            opacity: loading ? 0.55 : 1,
            transition: 'opacity 120ms linear'
          }}
        >
          {children}
        </div>
      )}

      {truncatedNote && notesLine && !showTable && <div style={{ fontSize: '11px', color: theme.ink.muted, padding: '6px 2px 0' }}>{truncatedNote}</div>}
    </div>
  );
};

/** Provider-not-registered errors mean an optional connector (e.g. one a module brings) is not configured here. */
const isMissingProviderError = (error: string): boolean => /data provider is not registered/i.test(error);

/** Errors that mean "the author has not finished the widget", not "the data failed". */
const isConfigError = (error: string): boolean => {
  const known = [
    translate('widget.noDataSource', 'No data source configured'),
    translate('pivot.noDataSource', 'No data source configured'),
    translate('props.dynamictabs.noDataSource', 'No data source configured.'),
    'No data source configured',
    translate('widget.receiverOperatingCurve.fieldsMissing', 'Fields missing'),
    translate('widget.confusion.fieldsMissing', 'Fields missing')
  ];
  return known.some(k => error.startsWith(k.replace(/\.$/, ''))) || /^Fields missing/i.test(error);
};

const TableTwin: React.FC<{ theme: VizTheme; columns: TableColumn[]; rows: any[] }> = ({ theme, columns, rows }) => (
  <div style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
      <thead>
        <tr>
          {columns.map(c => (
            <th
              key={c.key}
              style={{
                textAlign: c.align || (c.key === columns[0].key ? 'left' : 'right'),
                padding: '4px 6px',
                borderBottom: `1px solid ${theme.grid}`,
                color: theme.ink.secondary,
                fontWeight: 600,
                position: 'sticky',
                top: 0,
                background: theme.surface
              }}
            >
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {columns.map(c => (
              <td
                key={c.key}
                style={{
                  textAlign: c.align || (c.key === columns[0].key ? 'left' : 'right'),
                  padding: '4px 6px',
                  borderBottom: `1px solid ${theme.grid}`,
                  color: theme.ink.primary,
                  ...(c.align === 'left' ? {} : tabularNums)
                }}
              >
                {c.format ? applyFormat(r[c.key], c.format) : String(r[c.key] ?? '-')}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** A uniform tooltip frame for recharts and for our own SVG. */
export const tooltipStyle = (theme: VizTheme): React.CSSProperties => ({
  background: theme.surface,
  border: `1px solid ${theme.grid}`,
  borderRadius: 'var(--apb-radius-sm)',
  boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
  padding: '6px 8px',
  fontSize: '11px',
  color: theme.ink.primary,
  fontFamily: MARKS.fontFamily
});

export default ChartFrame;
