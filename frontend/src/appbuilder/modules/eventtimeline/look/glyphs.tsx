import React from 'react';
import { LINE_ICONS, LINE_STROKE } from '../../../icons/lineIcons';
import { builtinKey } from '../../../icons/builtinIcons';
import { iconGlyph } from '../../../icons/iconLibrary';
import type { StatusLevel } from './tokens';

/**
 * The drawn pieces the timeline styles share: the status shape (the same
 * shapes as the graph's status marks, at any size) and a line icon. SVG
 * elements in pixel coordinates; StatusMark wraps one for HTML (legend,
 * tooltip, cards).
 */

/**
 * A status shape `size` px across centred on (cx, cy): critical a disc with "!", warning a triangle with "!", good a
 * disc with a tick (`hollow`: a ring), mark a small diamond. The inner sign is drawn only from 10 px on, where it can
 * be read.
 */
export const StatusShape: React.FC<{
  level: StatusLevel;
  cx: number;
  cy: number;
  size: number;
  color: string;
  surface: string;
  hollow?: boolean;
  ring?: number;
}> = ({ level, cx, cy, size, color, surface, hollow = false, ring = 1.5 }) => {
  const k = size / 20;
  const sign = size >= 10;
  const sw = ring / k;
  let body: React.ReactNode;
  if (level === 'warning') {
    body = (
      <>
        <path d="M10 1.2 19 17.8H1Z" fill={color} stroke={surface} strokeWidth={sw} strokeLinejoin="round" />
        {sign && (
          <>
            <rect x="9.05" y="7" width="1.9" height="5.6" rx=".95" fill="#fff" />
            <circle cx="10" cy="14.9" r="1.15" fill="#fff" />
          </>
        )}
      </>
    );
  } else if (level === 'good') {
    body = hollow ? (
      <>
        <circle cx="10" cy="10" r={10 - 0.8 / k} fill={surface} stroke={color} strokeWidth={1.6 / k} />
        {sign && <path d="M6.2 10.3 8.8 12.9 13.9 7.6" fill="none" stroke={color} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />}
      </>
    ) : (
      <>
        <circle cx="10" cy="10" r="9" fill={color} stroke={surface} strokeWidth={sw} />
        {sign && <path d="M6.2 10.3 8.8 12.9 13.9 7.6" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
      </>
    );
  } else if (level === 'critical') {
    body = (
      <>
        <circle cx="10" cy="10" r="9" fill={color} stroke={surface} strokeWidth={sw} />
        {sign && (
          <>
            <rect x="9" y="4.9" width="2" height="6.8" rx="1" fill="#fff" />
            <circle cx="10" cy="14.5" r="1.3" fill="#fff" />
          </>
        )}
      </>
    );
  } else {
    body = <rect x="4.2" y="4.2" width="11.6" height="11.6" rx="2.2" transform="rotate(45 10 10)" fill={color} stroke={surface} strokeWidth={sw} />;
  }
  return <g transform={`translate(${cx - size / 2} ${cy - size / 2}) scale(${k})`}>{body}</g>;
};

/** A status shape as an inline picture (legend, tooltip, cards). */
export const StatusMark: React.FC<{ level: StatusLevel; color: string; surface: string; size?: number; hollow?: boolean; title?: string }> = ({
  level,
  color,
  surface,
  size = 12,
  hollow,
  title
}) => (
  <svg
    width={size}
    height={size}
    viewBox={`0 0 ${size} ${size}`}
    aria-hidden={title ? undefined : true}
    role={title ? 'img' : undefined}
    style={{ display: 'inline-block', flex: 'none', verticalAlign: 'middle', overflow: 'visible' }}
  >
    {title && <title>{title}</title>}
    <StatusShape level={level} cx={size / 2} cy={size / 2} size={size} color={color} surface={surface} hollow={hollow} ring={1} />
  </svg>
);

/** The built-in key of an icon spec, or the spec itself (an upload or another icon name). */
export const iconKeyOf = (spec: unknown): string => {
  const raw = String(spec ?? '').trim();
  return builtinKey(raw) || raw;
};

/**
 * A line icon at (x, y), `size` px square, stroked in `stroke`. Built-in keys
 * are drawn inline (sharp at every zoom, no request); uploads and other
 * names come from the icon library as pictures (null until they are there).
 */
export const LineGlyph: React.FC<{ icon: string; x: number; y: number; size: number; stroke: string }> = ({ icon, x, y, size, stroke }) => {
  const key = iconKeyOf(icon);
  const line = LINE_ICONS[key];
  if (line) {
    return (
      <svg
        x={x}
        y={y}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={stroke}
        strokeWidth={LINE_STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
        pointerEvents="none"
        dangerouslySetInnerHTML={{ __html: line.glyph }}
      />
    );
  }
  const picture = iconGlyph(key, stroke);
  return picture ? <image href={picture.url} x={x} y={y} width={size} height={size} pointerEvents="none" /> : null;
};

/** A line icon as an inline picture (cards, tooltip). */
export const InlineGlyph: React.FC<{ icon: string; size?: number; stroke: string }> = ({ icon, size = 16, stroke }) => (
  <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" style={{ display: 'block', flex: 'none' }}>
    <LineGlyph icon={icon} x={0} y={0} size={size} stroke={stroke} />
  </svg>
);
