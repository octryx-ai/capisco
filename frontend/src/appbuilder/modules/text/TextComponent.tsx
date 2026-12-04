import React from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n } from '../../utils/textResolve';
import { resolveIcon } from '../../utils/AppIcon';

/**
 * Text with a typographic variant. The variants are the type scale of the platform's own result views
 * (title, body, small, muted, caption, eyebrow, metric), so a page built from widgets reads like a
 * dedicated view.
 */
export const TEXT_VARIANTS: Record<string, React.CSSProperties> = {
  default: { fontSize: '12px', lineHeight: 1.45 },
  title: { fontSize: '14px', fontWeight: 650, color: 'var(--apb-heading, #16181d)', lineHeight: 1.35 },
  body: { fontSize: '12px', lineHeight: 1.45 },
  strong: { fontSize: '12px', fontWeight: 600, color: 'var(--apb-heading, #16181d)', lineHeight: 1.45 },
  small: { fontSize: '12px', lineHeight: 1.45 },
  label: { fontSize: '12px', lineHeight: 1.4, color: 'var(--apb-heading, #16181d)' },
  'label-sm': { fontSize: '11px', lineHeight: 1.35, color: 'var(--apb-heading, #16181d)' },
  muted: { fontSize: '12px', color: 'var(--apb-muted, #656c7a)', lineHeight: 1.45 },
  note: { fontSize: '12px', color: 'var(--apb-muted, #656c7a)', lineHeight: 1.55, maxWidth: '440px', marginLeft: 'auto', marginRight: 'auto' },
  caption: { fontSize: '11px', color: 'var(--apb-muted, #656c7a)', lineHeight: 1.35 },
  eyebrow: { fontSize: '11px', fontWeight: 600, color: 'var(--apb-muted, #656c7a)', lineHeight: 1.35 },
  metric: {
    fontSize: '18px',
    fontWeight: 650,
    lineHeight: 1.2,
    letterSpacing: '-.3px',
    fontVariantNumeric: 'tabular-nums',
    color: 'var(--apb-heading, #16181d)'
  },
  'metric-sm': {
    fontSize: '14px',
    fontWeight: 650,
    lineHeight: 1.2,
    letterSpacing: '-.2px',
    fontVariantNumeric: 'tabular-nums',
    color: 'var(--apb-heading, #16181d)'
  }
};

const asBool = (value: unknown) => value === true || value === 'true';

export const TextComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const text = resolveI18n(component.content, t);
  if (!editMode && !text.trim() && (asBool(p.hideWhenEmpty) || Boolean(p.icon))) return null;
  const variant = TEXT_VARIANTS[String(p.variant || 'default')] || TEXT_VARIANTS.default;
  // Optional leading icon (info notes, status lines).
  const icon = resolveIcon(p.icon ? String(p.icon) : '');
  const Icon = icon.Component;
  const align = ['left', 'center', 'right'].includes(String(p.align)) ? (String(p.align) as 'left' | 'center' | 'right') : undefined;
  const customFontSizePx = p.valueSize === 'custom' && Number(p.fontSizePx) > 0 ? Math.max(10, Math.min(72, Math.round(Number(p.fontSizePx)))) : null;
  const sizeClass =
    p.valueSize === 'sm' || p.valueSize === 'md' || p.valueSize === 'lg'
      ? `apb-text-size--${p.valueSize}`
      : customFontSizePx
        ? 'apb-text-size--custom'
        : undefined;
  return (
    <div
      className={sizeClass}
      style={
        {
          ...variant,
          ...(sizeClass ? { fontSize: undefined } : {}),
          ...(customFontSizePx ? { '--apb-text-custom-size': `${customFontSizePx}px` } : {}),
          ...(align ? { textAlign: align } : {}),
          ...(p.color ? { color: String(p.color) } : {}),
          whiteSpace: asBool(p.nowrap) ? 'nowrap' : asBool(p.multiline) ? 'pre-line' : undefined,
          overflowWrap: 'break-word',
          ...(Icon ? { display: 'flex', gap: '8px', alignItems: 'flex-start' } : {}),
          ...(Number(p.minHeight) > 0 ? { minHeight: `${Math.min(400, Number(p.minHeight))}px` } : {}),
          cursor: editMode ? 'pointer' : 'default'
        } as React.CSSProperties
      }
    >
      {Icon &&
        (icon.source === 'lucide' ? (
          <Icon size={14} aria-hidden style={{ flexShrink: 0, marginTop: '2px' }} />
        ) : (
          <Icon aria-hidden style={{ width: 14, height: 14, flexShrink: 0, marginTop: '2px' }} />
        ))}
      {Icon ? (
        <span>{text || (editMode ? t('widget.text.placeholder', { defaultValue: 'Text' }) : '')}</span>
      ) : (
        text || (editMode ? t('widget.text.placeholder', { defaultValue: 'Text' }) : '')
      )}
    </div>
  );
};
