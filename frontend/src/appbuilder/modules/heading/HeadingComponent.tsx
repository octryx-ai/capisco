import React from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n } from '../../utils/textResolve';
import { resolveIcon } from '../../utils/AppIcon';

export const HeadingComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const level = component.properties?.level || 'h2';

  const fontSize =
    {
      h1: '20px',
      h2: '16px',
      h3: '14px',
      h4: '13px',
      h5: '12px',
      h6: '11px'
    }[level] || '16px';

  // Optional icon before the text (any icon name the platform resolves).
  const props = component.properties || {};
  const icon = resolveIcon(props.icon ? String(props.icon) : '');
  const Icon = icon.Component;
  const customFontSizePx =
    props.valueSize === 'custom' && Number(props.fontSizePx) > 0 ? Math.max(10, Math.min(72, Math.round(Number(props.fontSizePx)))) : null;
  const sizeClass =
    props.valueSize === 'sm' || props.valueSize === 'md' || props.valueSize === 'lg'
      ? `apb-heading-size--${props.valueSize}`
      : customFontSizePx
        ? 'apb-heading-size--custom'
        : undefined;
  const presetPx =
    props.valueSize === 'sm'
      ? '14px'
      : props.valueSize === 'md'
        ? '16px'
        : props.valueSize === 'lg'
          ? '20px'
          : customFontSizePx
            ? `${customFontSizePx}px`
            : null;
  const size = presetPx || (/^\d{1,2}px$/.test(String(props.fontSize || '')) ? String(props.fontSize) : fontSize);
  const align = ['left', 'center', 'right'].includes(String(props.align)) ? String(props.align) : undefined;
  // iconPlacement "tile": the icon sits in a soft square above the heading (empty states).
  const tile = props.iconPlacement === 'tile' && !!Icon;
  const iconSize = tile ? 22 : Math.round(parseInt(size, 10) * 1.1);
  const iconNode = Icon ? (
    icon.source === 'lucide' ? (
      <Icon key="icon" size={iconSize} strokeWidth={1.8} aria-hidden />
    ) : (
      <Icon key="icon" style={{ width: iconSize, height: iconSize }} aria-hidden />
    )
  ) : null;
  const heading = React.createElement(
    level,
    {
      className: sizeClass,
      style: {
        fontSize: sizeClass ? undefined : size,
        ...(customFontSizePx ? { '--apb-heading-custom-size': `${customFontSizePx}px` } : {}),
        fontWeight: 'bold',
        margin: 0,
        textAlign: align as React.CSSProperties['textAlign'],
        display: Icon && !tile ? 'flex' : undefined,
        alignItems: Icon && !tile ? 'center' : undefined,
        justifyContent: Icon && !tile && align === 'center' ? 'center' : undefined,
        gap: Icon && !tile ? '10px' : undefined,
        cursor: editMode ? 'pointer' : 'default'
      } as React.CSSProperties
    },
    tile ? null : iconNode,
    resolveI18n(component.content, t) || 'Heading'
  );
  if (!tile) return heading;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center' }}>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 50,
          height: 50,
          borderRadius: 'var(--apb-radius)',
          background: 'var(--apb-surface-sunken, #f6f7f9)',
          color: 'var(--apb-muted, #656c7a)',
          marginBottom: 14
        }}
      >
        {iconNode}
      </div>
      {heading}
    </div>
  );
};
