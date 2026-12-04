import React from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveAll, resolveI18n } from '../../utils/textResolve';

/**
 * Divider with optional text. Without text a plain line, with text a line with
 * an embedded label (alignment configurable).
 */

const asNumber = (value: any, fallback: number): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

export const DividerComponent: React.FC<ComponentRenderProps> = ({ component }) => {
  const { t } = useTranslation();
  const props = component.properties || {};

  const text = resolveAll(resolveI18n(props.text || component.content, t)).trim();
  const align = String(props.align || 'center');
  const thickness = asNumber(props.thickness, 1);
  const color = props.color ? String(props.color) : 'var(--apb-border)';
  const lineStyle = String(props.lineStyle || 'solid');
  const textColor = props.textColor ? String(props.textColor) : 'var(--apb-muted)';
  const marginY = asNumber(props.marginY, 12);

  const line: React.CSSProperties = {
    flex: 1,
    borderTop: `${thickness}px ${lineStyle} ${color}`
  };

  if (!text) {
    return <div style={{ width: '100%', margin: `${marginY}px 0`, borderTop: `${thickness}px ${lineStyle} ${color}` }} />;
  }

  const showLeadingLine = align !== 'left';
  const showTrailingLine = align !== 'right';

  return (
    <div style={{ width: '100%', display: 'flex', alignItems: 'center', margin: `${marginY}px 0` }}>
      {showLeadingLine && <div style={line} />}
      <span
        style={{
          fontSize: '12px',
          color: textColor,
          whiteSpace: 'nowrap',
          paddingLeft: showLeadingLine ? '10px' : 0,
          paddingRight: showTrailingLine ? '10px' : 0
        }}
      >
        {text}
      </span>
      {showTrailingLine && <div style={line} />}
    </div>
  );
};
