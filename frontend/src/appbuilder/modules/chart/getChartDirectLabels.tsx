import type { VizTheme } from '../../viz/theme';
import { MARKS, PLOT_MARGIN } from '../../viz';
import type { SeriesDef } from './chartSeries';

interface GetChartDirectLabelsOptions {
  seriesDefs: SeriesDef[] | { key: string; label: string; color: string; }[];
  theme: VizTheme;
}

export function getChartDirectLabels({
  seriesDefs,
  theme,
}: GetChartDirectLabelsOptions) {
  /**
   * Direct labels at the line ends - ALL in ONE element. Before, every series carried its own label: none
   * knew where the others were drawing.
   */
  const directLabels = (chartProps: any) => {
    const offset = chartProps?.offset;
    const items = chartProps?.formattedGraphicalItems;
    // Without a plot area or series points nothing can be placed reliably.
    // Better no label then than one in the wrong place - the legend still
    // carries the names.
    if (!offset || typeof offset.top !== 'number' || typeof offset.height !== 'number') return null;
    if (!Array.isArray(items) || items.length === 0) return null;

    const row = MARKS.labelFontSize + 2;
    const gap = MARKS.labelMinGap;

    // Last point per series. Series on the second axis are left out - they
    // have their own scale and end somewhere else.
    const markers = seriesDefs
      .map((s) => {
        const matches = items.find((it: any) => (it?.props?.dataKey ?? it?.item?.props?.dataKey) === s.key);
        const seriesPoints = matches?.props?.points;
        if (!Array.isArray(seriesPoints)) return null;
        // Search from the back: a series can have gaps at the end, and then
        // the last DRAWN point is where the line really stops.
        for (let i = seriesPoints.length - 1; i >= 0; i--) {
          const p = seriesPoints[i];
          if (typeof p?.x === 'number' && typeof p?.y === 'number' && Number.isFinite(p.y)) {
            return { label: s.label, color: s.color, x: p.x, y: p.y, ly: p.y };
          }
        }
        return null;
      })
      .filter(Boolean) as Array<{ label: string; color: string; x: number; y: number; ly: number }>;

    if (markers.length === 0) return null;

    // The band the names may occupy. At the bottom the minimum gap stays free: the lowest axis label (the
    // "0") sits there, in the same strip to the right of the plot area.
    const upperBound = offset.top + row / 2;
    const lowerBound = offset.top + offset.height - gap;

    // Is the height enough for all names with the minimum gap? If not, the
    // legend has to do - see above.
    if ((markers.length - 1) * gap > lowerBound - upperBound) return null;

    markers.sort((a, b) => a.y - b.y);
    // Pass 1: push down from top to bottom to the minimum gap.
    let before = upperBound - gap;
    markers.forEach((m) => {
      m.ly = Math.max(m.y, before + gap);
      before = m.ly;
    });
    // Pass 2: pull back from bottom to top into the band.
    let lowerEdge = lowerBound;
    for (let i = markers.length - 1; i >= 0; i--) {
      markers[i].ly = Math.min(markers[i].ly, lowerEdge);
      lowerEdge = markers[i].ly - gap;
    }

    return (
      <g>
        {markers.map((m) => {
          // THE SAME measure the right margin was computed with
          const textX = m.x + PLOT_MARGIN.labelGap;
          const shifted = Math.abs(m.ly - m.y) > MARKS.labelLeaderThreshold;
          return (
            <g key={m.label}>
              {shifted && (
                <line
                  x1={m.x + MARKS.dotRadius}
                  y1={m.y}
                  x2={textX - 2}
                  y2={m.ly}
                  stroke={m.color}
                  strokeWidth={MARKS.gridWidth}
                  // The line only associates, it is not a data value - hence
                  // weaker than the series itself.
                  strokeOpacity={0.6}
                />
              )}
              <text
                x={textX}
                y={m.ly}
                dominantBaseline="central"
                style={{ fontFamily: MARKS.fontFamily, fontSize: MARKS.labelFontSize, fill: theme.ink.secondary }}
              >
                {m.label}
              </text>
            </g>
          );
        })}
      </g>
    );
  };

  return {
    directLabels,
  };
}
