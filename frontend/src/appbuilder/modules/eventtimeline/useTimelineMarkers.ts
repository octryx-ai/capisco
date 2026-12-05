import { useMemo } from 'react';
import type { TFunc } from '../../../utils/translateFunction';
import type { VizTheme } from '../../viz/theme';
import { resolveI18n } from '../../utils/textResolve';
import { useAppBuilderStore } from '../../store';
import { markerTime, safeColor, type parseMarkers } from './eventModel';
import type { MarkerView } from './views/types';

interface TimelineMarkersInput {
  markersDef: ReturnType<typeof parseMarkers>;
  theme: VizTheme;
  t: TFunc;
  params: Record<string, any>;
  rows: any[];
  lo: number;
  hi: number;
}

/** The configured markers (fixed times, now, a field of the rows or of a page query) that fall into the visible range. */
export function useTimelineMarkers({ markersDef, theme, t, params, rows, lo, hi }: TimelineMarkersInput): MarkerView[] {
  const queryStates = useAppBuilderStore(s => s.queryStates);
  return useMemo<MarkerView[]>(
    () =>
      markersDef
        .map((m, i) => ({
          key: i,
          label: resolveI18n(m.label || '', t),
          color: safeColor(m.color && (theme.status as any)[m.color] ? (theme.status as any)[m.color] : m.color) || theme.status.critical,
          now: (m.source || '') === 'now',
          time: markerTime(m, {
            now: Date.now(),
            params,
            rows,
            queryRow: name => {
              const data = (queryStates as any)?.[name]?.data;
              return Array.isArray(data) && data.length ? data[0] : null;
            }
          }) as number
        }))
        .filter(m => m.time !== null && m.time >= lo && m.time <= hi),
    [markersDef, theme, params, rows, queryStates, lo, hi, t]
  );
}
