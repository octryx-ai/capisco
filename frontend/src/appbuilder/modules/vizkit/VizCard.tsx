import React from 'react';
import { useTranslation } from 'react-i18next';
import { ChartFrame } from '../../viz/ChartFrame';
import type { LegendEntry, TableColumn } from '../../viz/ChartFrame';
import { ChartMenu } from '../../viz/ChartMenu';
import { downloadBlob, downloadCsv, downloadXlsx, exportFileName, svgToPng } from '../../viz/chartExport';
import type { VizTheme } from '../../viz/theme';

/**
 * The card of every chart of this family: the tile surface, the shared
 * ChartFrame (title, legend, table twin, notes) and - unless switched off - the
 * export menu with PNG (the SVG marked data-export="chart"), CSV and Excel
 * (the columns of the table twin, the same values the reader can switch to).
 */
interface Props {
  theme: VizTheme;
  title: string;
  subtitle?: string;
  /** automatic caption (counts, totals): shown only with showSummary, else the title's tooltip */
  summary?: string;
  showSummary?: boolean;
  legend?: LegendEntry[];
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyText?: string;
  tableColumns: TableColumn[];
  tableRows: any[];
  /** rows for CSV / Excel when the table twin shows formatted text (raw numbers stay numbers) */
  exportRows?: any[];
  notes?: string[];
  exportMenu: boolean;
  /** the picture for PNG when the chart is not one SVG (a table): builds a detached SVG on demand */
  exportSvg?: () => SVGSVGElement | null;
  /** extra header controls before the export menu (a breadcrumb reset ...) */
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export const VizCard: React.FC<Props> = ({
  theme,
  title,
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
  exportRows,
  notes,
  exportMenu,
  exportSvg,
  actions,
  children
}) => {
  const { t } = useTranslation();
  const plotRef = React.useRef<HTMLDivElement>(null);
  const caption = [subtitle, showSummary ? summary : ''].filter(Boolean).join(' · ');
  const exportColumns = tableColumns.map(c => ({ key: c.key, label: c.label }));
  const items = exportMenu
    ? [
        {
          id: 'png',
          label: t('widget.chart.exportPng', { defaultValue: 'Image (PNG)' }),
          onSelect: async () => {
            const svg = exportSvg ? exportSvg() : (plotRef.current?.querySelector('svg[data-export="chart"]') as SVGSVGElement | null);
            if (!svg) throw new Error(t('widget.chart.exportNeedsChart', { defaultValue: 'Switch to the chart view to save the image.' }));
            const blob = await svgToPng(svg, {
              title,
              subtitle: caption || undefined,
              legend: legend?.map(l => ({ label: l.label, color: l.color })),
              background: theme.surface,
              ink: theme.ink.primary,
              inkSecondary: theme.ink.secondary
            });
            downloadBlob(blob, exportFileName(title, 'png'));
          }
        },
        {
          id: 'csv',
          label: t('widget.chart.exportCsv', { defaultValue: 'Data (CSV)' }),
          onSelect: () => downloadCsv(exportColumns, exportRows || tableRows, title)
        },
        {
          id: 'xlsx',
          label: t('widget.chart.exportXlsx', { defaultValue: 'Data (Excel)' }),
          onSelect: () => downloadXlsx(exportColumns, exportRows || tableRows, title)
        }
      ]
    : [];
  const header =
    actions || items.length ? (
      <>
        {actions}
        {items.length > 0 && <ChartMenu theme={theme} label={t('widget.chart.export', { defaultValue: 'Export' })} items={items} />}
      </>
    ) : undefined;
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        padding: 8,
        boxSizing: 'border-box',
        background: theme.surface,
        color: theme.ink.primary,
        border: `1px solid ${theme.grid}`,
        borderRadius: 'var(--apb-radius)'
      }}
    >
      <ChartFrame
        theme={theme}
        title={title}
        subtitle={subtitle}
        summary={summary}
        showSummary={showSummary}
        legend={legend}
        loading={loading}
        error={error}
        empty={empty}
        emptyText={emptyText}
        tableColumns={tableColumns}
        tableRows={tableRows}
        actions={header}
        truncatedNote={notes && notes.length ? notes.join(' ') : undefined}
      >
        <div ref={plotRef} style={{ width: '100%', height: '100%', minHeight: 0 }}>
          {children}
        </div>
      </ChartFrame>
    </div>
  );
};

/** Floating tooltip inside a positioned plot box, kept within the box. */
export const HoverTip: React.FC<{ theme: VizTheme; x: number; y: number; box: { w: number; h: number }; children: React.ReactNode }> = ({
  theme,
  x,
  y,
  box,
  children
}) => {
  const left = x > box.w * 0.6 ? undefined : x + 12;
  const right = x > box.w * 0.6 ? box.w - x + 12 : undefined;
  const top = Math.max(0, Math.min(y + 12, box.h - 60));
  return (
    <div
      role="tooltip"
      style={{
        position: 'absolute',
        left,
        right,
        top,
        pointerEvents: 'none',
        zIndex: 5,
        maxWidth: 280,
        background: theme.surface,
        color: theme.ink.primary,
        border: `1px solid ${theme.grid}`,
        borderRadius: 'var(--apb-radius-sm)',
        boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
        padding: '6px 8px',
        fontSize: '11px',
        lineHeight: 1.45
      }}
    >
      {children}
    </div>
  );
};
