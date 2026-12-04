import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n, resolveAll } from '../../utils/textResolve';

/**
 * Slider on input[type=range] publishing a number, so bindings can compute with it. The value is also written to
 * window.appBuilderActionInputs, where substituteVars reads ${input.<name>}.
 */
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

export const SliderComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const stateName = (p.stateName as string) || undefined;
  const min = num(p.min, 0);
  const max = num(p.max, 100);
  const step = num(p.step, 1) || 1;
  const showValue = p.showValue !== false && p.showValue !== 'false';
  const showTicks = p.showTicks === true || p.showTicks === 'true';
  const unit = resolveI18n(p.unit, t);

  const [value, setValue] = useState<number>(() => num(resolveAll(p.defaultValue || ''), min));

  useEffect(() => {
    const initial = num(resolveAll(p.defaultValue || ''), min);
    setValue(initial);
    publishValue(component.id, stateName, initial);
     
  }, [p.defaultValue, min, stateName, component.id]);

  const onChange = useCallback((raw: string) => {
    const next = Number(raw);
    setValue(next);
    publishValue(component.id, stateName, next);
  }, [component.id, stateName]);

  const label = resolveI18n(p.label, t);
  const help = resolveI18n(p.helpText, t);
  const required = p.required === true || p.required === 'true';

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {(label || showValue) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
          <label style={{ fontSize: '12px', fontWeight: 500, color: 'var(--apb-text, #4a5058)' }}>
            {label}
            {required && <span style={{ color: 'var(--cs-danger-ink)' }}> *</span>}
          </label>
          {showValue && (
            <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--apb-heading, #16181d)', whiteSpace: 'nowrap' }}>
              {value}{unit ? ` ${unit}` : ''}
            </span>
          )}
        </div>
      )}
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        disabled={p.disabled === true || p.disabled === 'true'}
        onChange={(e) => onChange(e.target.value)}
        style={{ width: '100%', accentColor: 'var(--cs-accent)', cursor: 'pointer' }}
      />
      {showTicks && (
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>
          <span>{min}</span>
          <span>{max}</span>
        </div>
      )}
      {help && <span style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>{help}</span>}
    </div>
  );
};
