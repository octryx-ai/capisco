import React from 'react';
import { MARKS, textWidth } from '../../viz/theme';

/**
 * Axis title rotated along the y axis, centred on the plot and fitted to its
 * height (chart label size; a title longer than the axis is shortened with an
 * ellipsis, full text in the SVG title).
 *
 * <p>recharts' own label (position insideLeft, angle -90) anchors the text at
 * its START in the middle of the axis, so it runs from the centre upwards and
 * only half the plot height is available - with the default 14-16px font the
 * SVG clipped "Events caught (TPR)" to "Events caught (T".
 */
export const fitAxisTitle = (text: string, room: number, fontSize: number = MARKS.labelFontSize): string => {
  if (!text || textWidth(text, fontSize) <= room) return text;
  let cut = text.length;
  while (cut > 1 && textWidth(text.slice(0, cut).trimEnd() + '…', fontSize) > room) cut--;
  return text.slice(0, cut).trimEnd() + '…';
};

export const YAxisTitle: React.FC<{ viewBox?: { x: number; y: number; width: number; height: number }; title: string; fill: string }> =
  ({ viewBox, title: value, fill }) => {
    if (!viewBox || !value) return null;
    const x = viewBox.x + MARKS.labelFontSize - 1;
    const y = viewBox.y + viewBox.height / 2;
    const shown = fitAxisTitle(value, Math.max(0, viewBox.height - 4));
    return <text x={x} y={y} transform={`rotate(-90 ${x} ${y})`} textAnchor="middle" fill={fill}
      fontSize={MARKS.labelFontSize} fontFamily={MARKS.fontFamily} data-testid="roc-y-title">
      {shown !== value && <title>{value}</title>}{shown}
    </text>;
  };
