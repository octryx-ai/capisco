import type React from 'react';
import type { TFunc } from '../../../utils/translateFunction';
import type { LegendEntry } from '../../viz/ChartFrame';
import type { VizTheme } from '../../viz/theme';
import { downloadBlob, downloadCsv, downloadXlsx, exportFileName, svgToPng } from '../../viz/chartExport';

interface ChartExportInput {
  t: TFunc;
  plotRef: React.RefObject<HTMLDivElement>;
  exportTitle: string;
  legend: LegendEntry[] | undefined;
  theme: VizTheme;
  exportColumns: { key: string; label: string }[];
  tableRows: Record<string, unknown>[];
}

/** The chart frame's export entries: the drawn picture as PNG and the table twin's values as CSV or Excel. */
export function chartExportMenuItems({ t, plotRef, exportTitle, legend, theme, exportColumns, tableRows }: ChartExportInput) {
  return [
    {
      id: 'png',
      label: t('widget.chart.exportPng', { defaultValue: 'Image (PNG)' }),
      onSelect: async () => {
        const svg = plotRef.current?.querySelector('svg.recharts-surface') as SVGSVGElement | null;
        if (!svg) throw new Error(t('widget.chart.exportNeedsChart', { defaultValue: 'Switch to the chart view to save the image.' }));
        const blob = await svgToPng(svg, {
          title: exportTitle,
          legend: legend?.map(l => ({ label: l.label, color: l.color })),
          background: theme.surface,
          ink: theme.ink.primary,
          inkSecondary: theme.ink.secondary
        });
        downloadBlob(blob, exportFileName(exportTitle, 'png'));
      }
    },
    {
      id: 'csv',
      label: t('widget.chart.exportCsv', { defaultValue: 'Data (CSV)' }),
      onSelect: () => downloadCsv(exportColumns, tableRows, exportTitle)
    },
    {
      id: 'xlsx',
      label: t('widget.chart.exportXlsx', { defaultValue: 'Data (Excel)' }),
      onSelect: () => downloadXlsx(exportColumns, tableRows, exportTitle)
    }
  ];
}
