import React from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveAll, resolveAllHtml, resolveI18n } from '../../utils/textResolve';
import { sanitizeHtml } from '../../utils/safeHtml';
import { resolveIcon } from '../../utils/AppIcon';
import { surfaceStyle, useDarkMode } from '../../utils/surface';

/**
 * Card: a frame with title, subtitle, optional icon, body and footer.
 * A purely structural element - values come from properties or from
 * placeholder resolution (${field}, ${param.x}, {{queries.x.data}}).
 */

const asBool = (value: any, fallback: boolean): boolean => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  return String(value).toLowerCase() === 'true';
};

const asNumber = (value: any, fallback: number): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const shadowFor = (shadow: string): string | undefined => {
  switch (shadow) {
    case 'sm':
    case 'md':
      return 'var(--apb-shadow)';
    case 'lg':
      return 'var(--apb-shadow-float)';
    default:
      return undefined;
  }
};

export const CardComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const props = component.properties || {};

  const title = resolveAll(resolveI18n(props.title, t));
  const subtitle = resolveAll(resolveI18n(props.subtitle, t));
  const footer = resolveAll(resolveI18n(props.footer, t));
  const bodySource = component.content || props.body || '';
  const bodyRaw = resolveAll(resolveI18n(bodySource, t));
  const body = bodyRaw
    || (editMode ? t('widget.card.editHint', { defaultValue: 'Card content: maintain the text in the properties' }) : '');

  const iconSpec = props.icon ? String(props.icon) : '';
  const resolved = resolveIcon(iconSpec);
  const IconComponent = resolved.Component;
  const rawIconColor = props.iconColor ? String(props.iconColor).trim() : '';
  const iconColor = !rawIconColor || rawIconColor.toLowerCase() === '#2f5ba8'
    ? 'var(--cs-accent)'
    : rawIconColor;
  const iconSize = asNumber(props.iconSize, 18);

  const dark = useDarkMode();
  const rawBg = props.background ? String(props.background).trim() : '';
  const ownReason = rawBg && rawBg.toLowerCase() !== '#ffffff' && rawBg.toLowerCase() !== '#fff' ? rawBg : '';
  const surface = ownReason
    ? surfaceStyle(ownReason, dark)
    : { backgroundColor: 'var(--apb-surface)', color: 'var(--apb-text)' };

  const rawBorder = props.borderColor ? String(props.borderColor).trim() : '';
  const borderColor = !rawBorder || rawBorder.toLowerCase() === '#e8e9ec'
    ? 'var(--apb-border)'
    : rawBorder;

  const cardStyle: React.CSSProperties = {
    width: '100%',
    boxSizing: 'border-box',
    ...surface,
    border: `${asNumber(props.borderWidth, 1)}px solid ${borderColor}`,
    borderRadius: props.radius && String(props.radius).trim() !== '' && String(props.radius) !== '8'
      ? `${asNumber(props.radius, 4)}px`
      : 'var(--apb-radius)',
    boxShadow: shadowFor(String(props.shadow || 'none')),
    padding: `${asNumber(props.padding, 14)}px`
  };

  const hasHeader = !!(title || subtitle || IconComponent);
  const bodyIsHtml = asBool(props.bodyIsHtml, true);

  return (
    <div style={cardStyle}>
      {hasHeader && (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginBottom: body || footer ? '12px' : 0 }}>
          {IconComponent && (
            <div style={{ flexShrink: 0, lineHeight: 1, paddingTop: '2px' }}>
              {resolved.source === 'lucide' ? (
                <IconComponent size={iconSize} color="currentColor" style={{ color: iconColor }} />
              ) : (
                <IconComponent size={iconSize} style={{ color: iconColor }} />
              )}
            </div>
          )}
          <div style={{ minWidth: 0 }}>
            {title && (
              <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--apb-heading)' }}>{title}</div>
            )}
            {subtitle && (
              <div style={{ fontSize: '12px', color: 'var(--apb-muted)', marginTop: '2px' }}>{subtitle}</div>
            )}
          </div>
        </div>
      )}

      {body && (
        <div style={{ fontSize: '14px', color: 'var(--apb-text)' }}>
          {bodyIsHtml ? (
            <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(bodyRaw ? resolveAllHtml(resolveI18n(bodySource, t)) : body) }} />
          ) : (
            <div style={{ whiteSpace: 'pre-wrap' }}>{body}</div>
          )}
        </div>
      )}

      {footer && (
        <div
          style={{
            marginTop: '12px',
            paddingTop: '10px',
            borderTop: '1px solid var(--apb-border)',
            fontSize: '12px',
            color: 'var(--apb-muted)'
          }}
        >
          {footer}
        </div>
      )}
    </div>
  );
};
