import React from 'react';
import { MARKS, inkOnFill, formatNumber, toNumber, tabularNums } from '../../viz';
import { OTHER } from './treemapModel';

/** Minimum size of a tile for a direct label. */
const LABEL_MIN_W = 56;
const LABEL_MIN_H = 30;
/** From this height on, the value line fits as well. */
const VALUE_MIN_H = 46;
/** Height of the group header line in a group's first tile. */
const HEADER_H = 15;
/** Extra gap on a tile side that lies on its group's border, so groups stay apart even when coloured by a value. */
const GROUP_GAP = 2;

const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
const cut = (text: string, width: number) => {
  const maxChars = Math.max(3, Math.floor((width - 10) / 6.5));
  return text.length > maxChars ? text.slice(0, maxChars - 1) + '…' : text;
};

/**
 * Tile content: recharts injects x/y/width/height/depth, the parent node as root and the node's data fields. Group
 * nodes draw nothing; a leaf opening a top-level group (its top-left tile) names the group in a bold header line.
 */
export const TreemapTile: React.FC<any> = props => {
  const { depth, theme, levels, root, otherLabel } = props;
  const leafDepth = levels + 1;
  if (depth !== leafDepth || props.width <= 0 || props.height <= 0) return null;

  let { x, y, width, height } = props as { x: number; y: number; width: number; height: number };
  if (levels > 0 && root && root.width > 0) {
    const left = near(x, root.x) ? GROUP_GAP : 0;
    const top = near(y, root.y) ? GROUP_GAP : 0;
    const right = near(x + width, root.x + root.width) ? GROUP_GAP : 0;
    const bottom = near(y + height, root.y + root.height) ? GROUP_GAP : 0;
    x += left;
    y += top;
    width = Math.max(0, width - left - right);
    height = Math.max(0, height - top - bottom);
  }

  const fill: string = props.fill || theme.deemphasis;
  const ink = inkOnFill(fill);
  const value = toNumber(props.value);
  const groupName: string | null = typeof props.opensGroup === 'string' ? (props.opensGroup === OTHER ? otherLabel : props.opensGroup) : null;
  const header = groupName && width >= 40 && height >= HEADER_H + 4 ? cut(groupName, width) : null;
  const shift = header ? HEADER_H : 0;
  // Direct labels only when they definitely fit (otherwise the tooltip takes over), at about 6.5px per character.
  const showLabel = width >= LABEL_MIN_W && height >= LABEL_MIN_H + shift;
  const showValue = showLabel && height >= VALUE_MIN_H + shift;

  return (
    <g>
      {/* A 2px gap between touching tiles - not a border */}
      <rect x={x} y={y} width={width} height={height} fill={fill} stroke={theme.surface} strokeWidth={MARKS.surfaceGap} />
      {header && (
        <text x={x + 6} y={y + 13} fontSize={MARKS.labelFontSize} fontWeight={700} fill={ink} data-group-header="true">
          {header}
        </text>
      )}
      {showLabel && (
        <text x={x + 6} y={y + 16 + shift} fontSize={MARKS.labelFontSize} fill={ink}>
          {cut(String(props.name ?? '-'), width)}
        </text>
      )}
      {showValue && value !== null && (
        <text x={x + 6} y={y + 30 + shift} fontSize={MARKS.labelFontSize} fill={ink} fillOpacity={0.8} style={tabularNums as any}>
          {formatNumber(value, Number.isInteger(value) ? 0 : 2)}
        </text>
      )}
    </g>
  );
};
