import {
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Label,
  ComposedChart,
  Customized,
  Brush,
  ReferenceArea,
  ReferenceLine
} from 'recharts';
import { bandElements, eventElements, referenceAreaElements, referenceLineElements, thresholdSeriesElements } from './overlays';
import { axisTickBySpec, parseFormatSpec } from '../../viz/seriesFormat';
import { MARKS, formatNumber, formatPercent } from '../../viz';
import { Y_AXIS_BAND, X_AXIS_BAND } from './chartPlotConstants';

import type { GetChartMarksOptions } from './chartMarksOptions';
export function getChartMarks({
  isPie,
  pieData,
  effectiveData,
  effX,
  pieValueKey,
  margin,
  opts,
  theme,
  clickable,
  onPoint,
  chosenX,
  DIMMED,
  formatText,
  formatValue,
  t,
  richTooltip,
  tooltipElement,
  tooltipProps,
  needsComposed,
  chartType,
  hasY2,
  stacked,
  horizontal,
  widestX,
  drawData,
  stackOffset,
  dragHandlers,
  showGrid,
  refAreas,
  axisIds,
  axisProps,
  valueAxisProps,
  yScale,
  leftSpec,
  xAxisLabel,
  axisTitle,
  hasXFormatter,
  xText,
  angle,
  xBand,
  yAxisLabel,
  y2AxisLabel,
  y2Scale,
  rightSpec,
  bandDefs,
  seriesDefs,
  markOf,
  lineInterpolation,
  seriesName,
  seriesChosen,
  activeDotFor,
  valueLabelFor,
  chosen,
  xChosen,
  y2Defs,
  y2ChartType,
  defaultMark,
  thresholdDefs,
  staticLines,
  profiles,
  eventInfo,
  drag,
  needDirectLabels,
  directLabels
}: GetChartMarksOptions) {
  const renderChart = () => {
    if (isPie) {
      const total = pieData.reduce((s, d) => s + d.value, 0);
      const rowForSlice = (slice: any) => effectiveData.find(r => r?.[effX] === slice?.raw) ?? { [effX]: slice?.raw, [pieValueKey]: slice?.value };
      return (
        <PieChart margin={margin}>
          <Pie
            data={pieData}
            dataKey="value"
            nameKey="name"
            outerRadius="72%"
            {...(opts.donut ? { innerRadius: '52%' } : {})}
            isAnimationActive={false}
            labelLine={{ stroke: theme.axis, strokeWidth: 1 }}
            {...(clickable ? { onClick: (d: any) => onPoint(rowForSlice(d?.payload ?? d), null, d?.payload?.raw ?? d?.raw), cursor: 'pointer' } : {})}
            label={(p: any) => {
              const share = total > 0 ? p.value / total : 0;
              // Direct label on the outside. Deliberately its own text element:
              // recharts would otherwise set the label in the SEGMENT COLOUR -
              // text never carries the series colour.
              return (
                <text
                  x={p.x}
                  y={p.y}
                  textAnchor={p.textAnchor}
                  dominantBaseline="central"
                  style={{ fontFamily: MARKS.fontFamily, fontSize: MARKS.labelFontSize, fill: theme.ink.secondary }}
                >
                  {`${p.name} ${formatPercent(share, 0)}`}
                </text>
              );
            }}
          >
            {pieData.map((s, i) => (
              // A 2px gap in the surface colour instead of a border
              <Cell
                key={i}
                fill={s.color}
                stroke={theme.surface}
                strokeWidth={MARKS.surfaceGap}
                {...(chosenX.size ? { fillOpacity: chosenX.has(String((s as any).raw)) ? 1 : DIMMED } : {})}
              />
            ))}
            {/* donut: the total sits in the hole */}
            {opts.donut && (
              <Label
                position="center"
                content={(p: any) => {
                  const vb = p?.viewBox;
                  if (!vb || typeof vb.cx !== 'number') return null;
                  return (
                    <g>
                      <text
                        x={vb.cx}
                        y={vb.cy - 7}
                        textAnchor="middle"
                        dominantBaseline="central"
                        style={{ fontFamily: MARKS.fontFamily, fontSize: 16, fontWeight: 600, fill: theme.ink.primary }}
                      >
                        {parseFormatSpec(formatText(pieValueKey)) ? formatValue(pieValueKey, total) : formatNumber(total, Number.isInteger(total) ? 0 : 2)}
                      </text>
                      <text
                        x={vb.cx}
                        y={vb.cy + 11}
                        textAnchor="middle"
                        dominantBaseline="central"
                        style={{ fontFamily: MARKS.fontFamily, fontSize: 11, fill: theme.ink.secondary }}
                      >
                        {t('widget.chart.total', { defaultValue: 'Total' })}
                      </text>
                    </g>
                  );
                }}
              />
            )}
          </Pie>
          {richTooltip ? tooltipElement : <Tooltip {...tooltipProps} formatter={(value: any, name: any) => [formatValue(pieValueKey, value), String(name)]} />}
        </PieChart>
      );
    }

    // With a second axis (or mixed marks, a band, a column threshold) the ComposedChart is needed
    const Wrapper: any = needsComposed ? ComposedChart : chartType === 'line' ? LineChart : chartType === 'area' ? AreaChart : BarChart;
    const leftAxisId = hasY2 ? { yAxisId: 'left' } : {};
    const barRadius = (isTop: boolean): any =>
      !stacked || isTop ? (horizontal ? [0, MARKS.barRadius, MARKS.barRadius, 0] : [MARKS.barRadius, MARKS.barRadius, 0, 0]) : undefined;
    const categoryWidth = horizontal ? Math.min(160, Math.max(Y_AXIS_BAND, Math.ceil(widestX) + 12)) : 0;
    return (
      <Wrapper
        data={drawData}
        margin={margin}
        barGap={MARKS.surfaceGap}
        barCategoryGap="22%"
        {...(horizontal ? { layout: 'vertical' } : {})}
        {...(stackOffset ? { stackOffset } : {})}
        {...dragHandlers}
      >
        {/* Grid as a single-colour hairline, across the value axis only - the category needs no line */}
        {showGrid && <CartesianGrid stroke={theme.grid} strokeWidth={MARKS.gridWidth} vertical={horizontal} horizontal={!horizontal} />}
        {/* reference areas lie behind everything */}
        {referenceAreaElements(theme, refAreas, { axisIds, horizontal })}
        {horizontal ? (
          <XAxis type="number" {...axisProps} {...valueAxisProps(yScale, leftSpec)} {...(xAxisLabel ? { height: X_AXIS_BAND + MARKS.axisTitleSpace } : {})}>
            {xAxisLabel ? axisTitle(xAxisLabel, 'insideBottom') : null}
          </XAxis>
        ) : (
          /*
           * Horizontal axis labels at equal steps with air between them: "equidistantPreserveStart" shows every nth label
           * and raises n until the minimum gap is met, adapting to the tile width. Recharts' default packs labels at
           * uneven steps until they become unreadable.
           */
          <XAxis
            dataKey={effX}
            {...axisProps}
            {...(hasXFormatter ? { tickFormatter: xText } : {})}
            interval="equidistantPreserveStart"
            minTickGap={MARKS.axisMinTickGap}
            {...(angle ? { angle, textAnchor: angle < 0 ? 'end' : 'start' } : {})}
            // Only WITH a title (or rotated labels) does the band grow; without
            // both recharts' default and the plot area stay unchanged.
            {...(xAxisLabel || angle ? { height: xBand + (xAxisLabel ? MARKS.axisTitleSpace : 0) } : {})}
          >
            {xAxisLabel ? axisTitle(xAxisLabel, 'insideBottom') : null}
          </XAxis>
        )}
        {horizontal ? (
          <YAxis
            type="category"
            dataKey={effX}
            {...axisProps}
            {...(hasXFormatter ? { tickFormatter: xText } : {})}
            interval="equidistantPreserveStart"
            minTickGap={2}
            width={categoryWidth + (yAxisLabel ? MARKS.axisTitleSpace : 0)}
          >
            {yAxisLabel ? axisTitle(yAxisLabel, 'insideLeft', -90) : null}
          </YAxis>
        ) : (
          <YAxis {...axisProps} {...leftAxisId} {...(yAxisLabel ? { width: Y_AXIS_BAND + MARKS.axisTitleSpace } : {})} {...valueAxisProps(yScale, leftSpec)}>
            {/* -90 degrees: the title reads bottom to top, as is usual */}
            {yAxisLabel ? axisTitle(yAxisLabel, 'insideLeft', -90) : null}
          </YAxis>
        )}
        {hasY2 && (
          <YAxis
            {...axisProps}
            yAxisId="right"
            orientation="right"
            {...(y2AxisLabel ? { width: Y_AXIS_BAND + MARKS.axisTitleSpace } : {})}
            {...valueAxisProps(y2Scale, rightSpec)}
          >
            {/* mirrored on the right: +90 degrees, so the title faces the axis */}
            {y2AxisLabel ? axisTitle(y2AxisLabel, 'insideRight', 90) : null}
          </YAxis>
        )}
        {tooltipElement}
        {/* the usual band lies under the series it belongs to */}
        {bandElements(bandDefs)}
        {seriesDefs.map((s, i) => {
          const isTop = i === seriesDefs.length - 1;
          const mark = markOf(s.key);
          const dash = opts.seriesStyles[s.key]?.dash;
          if (mark === 'line' || mark === 'step') {
            return (
              <Line
                key={s.key}
                {...leftAxisId}
                type={mark === 'step' ? 'stepAfter' : lineInterpolation}
                dataKey={s.key}
                name={seriesName(s.key)}
                stroke={s.color}
                strokeWidth={MARKS.lineWidth}
                {...(dash ? { strokeDasharray: '6 4' } : {})}
                {...(!seriesChosen(s.key) ? { strokeOpacity: DIMMED } : {})}
                isAnimationActive={false}
                // Dots r>=4 with a 2px ring in the surface colour
                dot={{ r: MARKS.dotRadius, fill: s.color, stroke: theme.surface, strokeWidth: 2 }}
                activeDot={activeDotFor(s)}
              >
                {valueLabelFor(s, 'line', false)}
              </Line>
            );
          }
          if (mark === 'area') {
            return (
              <Area
                key={s.key}
                {...leftAxisId}
                type={lineInterpolation}
                dataKey={s.key}
                name={seriesName(s.key)}
                stroke={s.color}
                strokeWidth={MARKS.lineWidth}
                {...(dash ? { strokeDasharray: '6 4' } : {})}
                fill={s.color}
                // Areas are a wash, not a solid block
                fillOpacity={MARKS.areaOpacity}
                isAnimationActive={false}
                stackId={stacked ? 'stack' : undefined}
                dot={{ r: MARKS.dotRadius, fill: s.color, stroke: theme.surface, strokeWidth: 2 }}
                activeDot={activeDotFor(s)}
              >
                {valueLabelFor(s, 'area', false)}
              </Area>
            );
          }
          return (
            <Bar
              key={s.key}
              {...leftAxisId}
              dataKey={s.key}
              name={seriesName(s.key)}
              fill={s.color}
              {...(dash ? { fillOpacity: 0.35 } : {})}
              isAnimationActive={false}
              maxBarSize={MARKS.barMaxThickness}
              // 4px radius at the data end; when stacked only the top segment carries it
              radius={barRadius(isTop)}
              stackId={stacked ? 'stack' : undefined}
              // stacked: a 2px gap in the surface colour between touching marks
              stroke={stacked ? theme.surface : dash ? s.color : undefined}
              strokeWidth={stacked ? MARKS.surfaceGap : dash ? 1 : undefined}
              {...(dash && !stacked ? { strokeDasharray: '4 2' } : {})}
              {...(clickable ? { onClick: (d: any) => onPoint(d?.payload, s.key), cursor: 'pointer' } : {})}
            >
              {chosen && drawData.map((r, j) => <Cell key={`cf${j}`} fillOpacity={xChosen(r?.[effX]) && seriesChosen(s.key) ? (dash ? 0.35 : 1) : DIMMED} />)}
              {valueLabelFor(s, 'bar', stacked)}
            </Bar>
          );
        })}
        {/* Series on the second axis: lines by default, so that the orders of
            magnitude separate visually (volume bars + rate line) */}
        {y2Defs.map(s => {
          const mark = opts.seriesStyles[s.key]?.mark ?? (y2ChartType === 'bar' ? 'bar' : 'line');
          const dash = opts.seriesStyles[s.key]?.dash;
          if (mark === 'bar') {
            return (
              <Bar
                key={s.key}
                yAxisId="right"
                dataKey={s.key}
                name={seriesName(s.key)}
                fill={s.color}
                isAnimationActive={false}
                maxBarSize={MARKS.barMaxThickness}
                radius={[MARKS.barRadius, MARKS.barRadius, 0, 0]}
                {...(clickable ? { onClick: (d: any) => onPoint(d?.payload, s.key), cursor: 'pointer' } : {})}
              >
                {chosen && drawData.map((r, j) => <Cell key={`cf${j}`} fillOpacity={xChosen(r?.[effX]) && seriesChosen(s.key) ? 1 : DIMMED} />)}
                {valueLabelFor(s, 'bar', false)}
              </Bar>
            );
          }
          if (mark === 'area') {
            return (
              <Area
                key={s.key}
                yAxisId="right"
                type={lineInterpolation}
                dataKey={s.key}
                name={seriesName(s.key)}
                stroke={s.color}
                strokeWidth={MARKS.lineWidth}
                fill={s.color}
                fillOpacity={MARKS.areaOpacity}
                isAnimationActive={false}
                dot={{ r: MARKS.dotRadius, fill: s.color, stroke: theme.surface, strokeWidth: 2 }}
                activeDot={activeDotFor(s)}
              />
            );
          }
          return (
            <Line
              key={s.key}
              yAxisId="right"
              type={mark === 'step' ? 'stepAfter' : lineInterpolation}
              dataKey={s.key}
              name={seriesName(s.key)}
              stroke={s.color}
              strokeWidth={MARKS.lineWidth}
              {...(dash ? { strokeDasharray: '6 4' } : {})}
              isAnimationActive={false}
              dot={{ r: MARKS.dotRadius, fill: s.color, stroke: theme.surface, strokeWidth: 2 }}
              activeDot={activeDotFor(s)}
            >
              {valueLabelFor(s, 'line', false)}
            </Line>
          );
        })}
        {/* the x this chart filters the page on: a quiet line through it (bars dim the others instead) */}
        {defaultMark !== 'bar' &&
          drawData
            .filter(r => chosenX.size > 0 && chosenX.has(String(r?.[effX])))
            .map(r => (
              <ReferenceLine
                key={`cf-${String(r?.[effX])}`}
                {...(horizontal ? { y: r?.[effX] } : { x: r?.[effX] })}
                {...leftAxisId}
                stroke={theme.ink.secondary}
                strokeWidth={1.5}
                strokeDasharray="4 3"
                ifOverflow="hidden"
              />
            ))}
        {referenceAreaElements(theme, refAreas, { axisIds, horizontal, labelsOnly: true })}
        {thresholdSeriesElements(theme, thresholdDefs)}
        {referenceLineElements(theme, staticLines, {
          axisIds,
          horizontal,
          formatValue: (axis, v) => (axis === 'y2' ? axisTickBySpec(v, rightSpec, { profiles }) : axisTickBySpec(v, leftSpec, { profiles }))
        })}
        {eventElements(theme, eventInfo.marks, horizontal, axisIds)}
        {drag && drag.a !== drag.b && (
          <ReferenceArea x1={drag.a} x2={drag.b} {...leftAxisId} fill={theme.ink.muted} fillOpacity={0.12} stroke={theme.axis} strokeOpacity={0.8} />
        )}
        {opts.zoom === 'brush' && !horizontal && drawData.length > 2 && (
          <Brush dataKey={effX} height={22} travellerWidth={8} stroke={theme.axis} fill={theme.surface} {...(hasXFormatter ? { tickFormatter: xText } : {})} />
        )}
        {/* Last, so the names lie above the lines - and as ONE element, so
            that they know about each other and can be spread out. */}
        {needDirectLabels && <Customized component={directLabels} />}
      </Wrapper>
    );
  };

  return {
    renderChart
  };
}
