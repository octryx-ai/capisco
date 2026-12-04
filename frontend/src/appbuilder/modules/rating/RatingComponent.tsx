import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Star } from 'lucide-react';
import { ComponentRenderProps } from '../registry';
import { resolveI18n, resolveAll } from '../../utils/textResolve';

/** Star rating 1.. N (Lucide icons, no half stars). */
const publishValue = (componentId: string, stateName: string | undefined, value: any) => {
  const w = window as any;
  w.appBuilderInputs = { ...(w.appBuilderInputs || {}), [componentId]: value };
  w.appBuilderActionInputs = { ...(w.appBuilderActionInputs || {}), [componentId]: value };
  if (stateName) {
    w.appBuilderInputs[stateName] = value;
    w.appBuilderActionInputs[stateName] = value;
  }
  document.dispatchEvent(new CustomEvent('appbuilder-input-changed', {
    detail: { componentId, name: stateName || componentId, value }
  }));
};

const num = (raw: any, fallback: number): number => {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
};

export const RatingComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const stateName = (p.stateName as string) || undefined;
  const required = p.required === true || p.required === 'true';
  const disabled = p.disabled === true || p.disabled === 'true';
  const count = Math.max(1, Math.min(20, num(p.maxRating, 5)));
  const size = Math.max(12, num(p.starSize, 22));
  const color = (p.color as string) || 'var(--cs-warn)';
  const showValue = p.showValue === true || p.showValue === 'true';

  const [value, setValue] = useState<number>(() => num(resolveAll(p.defaultValue || ''), 0));
  const [hover, setHover] = useState<number>(0);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const initial = num(resolveAll(p.defaultValue || ''), 0);
    setValue(initial);
    publishValue(component.id, stateName, initial);
     
  }, [p.defaultValue, stateName, component.id]);

  const select = useCallback((rank: number) => {
    if (disabled) return;
    setTouched(true);
    const next = rank === value && !required ? 0 : rank;
    setValue(next);
    publishValue(component.id, stateName, next);
  }, [component.id, stateName, value, required, disabled]);

  const label = resolveI18n(p.label, t);
  const help = resolveI18n(p.helpText, t);
  const invalid = required && touched && !editMode && value === 0;
  const active = hover > 0 ? hover : value;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {label && (
        <label style={{ fontSize: '12px', fontWeight: 500, color: 'var(--apb-text, #4a5058)' }}>
          {label}
          {required && <span style={{ color: 'var(--cs-danger-ink)' }}> *</span>}
        </label>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }} onMouseLeave={() => setHover(0)}>
        {Array.from({ length: count }, (_, i) => i + 1).map(rank => (
          <button
            key={rank}
            type="button"
            aria-label={`${rank}`}
            disabled={disabled}
            onMouseEnter={() => !disabled && setHover(rank)}
            onClick={() => select(rank)}
            style={{
              background: 'none',
              border: 'none',
              padding: '1px',
              lineHeight: 0,
              cursor: disabled ? 'default' : 'pointer',
              color: rank <= active ? color : 'var(--apb-border-field)'
            }}
          >
            <Star size={size} fill={rank <= active ? 'currentColor' : 'none'} />
          </button>
        ))}
        {showValue && (
          <span style={{ marginLeft: '8px', fontSize: '14px', color: 'var(--apb-heading, #16181d)' }}>{value} / {count}</span>
        )}
      </div>
      {invalid ? (
        <span style={{ fontSize: '11px', color: 'var(--cs-danger-ink)' }}>{t('widget.ratingRequired', { defaultValue: "Rating required" })}</span>
      ) : help ? (
        <span style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>{help}</span>
      ) : null}
    </div>
  );
};
