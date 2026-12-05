import React from 'react';
import type { TFunc } from '../../../utils/translateFunction';
import type { VizTheme } from '../../viz/theme';
import { resolveI18n } from '../../utils/textResolve';
import { ReferenceValue } from '../../components/common/ReferenceValue';
import type { SeriesDef } from './chartSeries';

interface ChartSinglePointSummaryProps {
  point: Record<string, any>;
  theme: VizTheme;
  t: TFunc;
  title: string;
  effX: string;
  effY: string[];
  seriesDefs: SeriesDef[];
  yAxisLabel: string;
  xDisplay: (value: unknown) => React.ReactNode;
  properties: Record<string, any> | undefined;
}

/** A chart answer of one point shown as a summary line (singlePointMode 'summary') instead of a lone mark. */
export function ChartSinglePointSummary({ point, theme, t, title, effX, effY, seriesDefs, yAxisLabel, xDisplay, properties }: ChartSinglePointSummaryProps) {
  return (
    <section style={{ padding: 12, background: theme.surface, border: `1px solid ${theme.grid}`, borderRadius: 'var(--apb-radius)' }}>
      <strong style={{ color: theme.ink.primary }}>{title}</strong>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
        <time>{xDisplay(point[effX])}</time>
        {effY.map(field => (
          <span key={field}>
            {resolveI18n(
              seriesDefs.find(series => series.key === field)?.label === field
                ? yAxisLabel || field
                : seriesDefs.find(series => series.key === field)?.label || yAxisLabel || field,
              t
            )}
            : <ReferenceValue value={point[field]} mappingListId={properties?.singlePointMappingListId} options={{ referencePresentation: 'compact' }} />
          </span>
        ))}
      </div>
      {properties?.singlePointNotice && (
        <small style={{ display: 'block', marginTop: 6, color: theme.ink.primary }}>{resolveI18n(properties.singlePointNotice, t)}</small>
      )}
    </section>
  );
}
