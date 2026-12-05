import React from 'react';
import type { TFunc } from '../../../utils/translateFunction';
import type { VizTheme } from '../../viz/theme';
import { MARKS } from '../../viz';
import { ChartMenu } from '../../viz/ChartMenu';

interface ChartFrameActionsProps {
  theme: VizTheme;
  t: TFunc;
  zoomed: boolean;
  setZoomRange: (range: [number, number] | null) => void;
  menuItems: React.ComponentProps<typeof ChartMenu>['items'];
}

/** The chart frame's header actions: "Reset zoom" while zoomed and the export menu when configured. */
export function ChartFrameActions({ theme, t, zoomed, setZoomRange, menuItems }: ChartFrameActionsProps) {
  return (
    <>
      {zoomed && (
        <button
          type="button"
          onClick={() => setZoomRange(null)}
          style={{
            minHeight: MARKS.hitTarget,
            padding: '4px 8px',
            fontSize: '11px',
            color: theme.ink.secondary,
            background: 'transparent',
            border: `1px solid ${theme.grid}`,
            borderRadius: 'var(--apb-radius-sm)',
            cursor: 'pointer'
          }}
        >
          {t('widget.chart.resetZoom', { defaultValue: 'Reset zoom' })}
        </button>
      )}
      {menuItems.length > 0 && <ChartMenu theme={theme} label={t('widget.chart.export', { defaultValue: 'Export' })} items={menuItems} />}
    </>
  );
}
