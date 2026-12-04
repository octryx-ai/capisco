import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveAll, resolveI18n } from '../../utils/textResolve';
import { usePageQuery } from '../../hooks/usePageData';

/**
 * Progress display as a bar or a ring. Value/maximum from properties (placeholders allowed) or from the
 * named page query.
 */

interface Threshold {
  max: number;
  color: string;
}

const parseThresholds = (raw: any): Threshold[] => {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((th: any) => th && th.color !== undefined && Number.isFinite(Number(th.max)))
      .map((th: any) => ({ max: Number(th.max), color: String(th.color) }))
      .sort((a, b) => a.max - b.max);
  } catch {
    return [];
  }
};

const asBool = (value: any, fallback: boolean): boolean => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  return String(value).toLowerCase() === 'true';
};

const asNumber = (value: any, fallback: number): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

export const ProgressComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const props = component.properties || {};

  const queryName = props.queryName ? String(props.queryName) : '';
  const query = usePageQuery(queryName || null);
  const row = query.exists ? query.row : null;

  const pickNumber = (field: any, fallbackTemplate: any, fallback: number): number => {
    const fieldName = field ? String(field) : '';
    if (query.exists && fieldName && row && row[fieldName] !== undefined && row[fieldName] !== null) {
      return asNumber(row[fieldName], fallback);
    }
    return asNumber(resolveAll(fallbackTemplate, row), fallback);
  };

  const value = pickNumber(props.valueField, props.value, editMode ? 35 : 0);
  const max = pickNumber(props.maxField, props.max, 100);
  const safeMax = max > 0 ? max : 100;
  const percent = Math.max(0, Math.min(100, (value / safeMax) * 100));

  const thresholds = useMemo(() => parseThresholds(props.thresholds), [props.thresholds]);
  const fallbackColor = props.color ? String(props.color) : 'var(--cs-accent)';
  const color = thresholds.find(th => percent <= th.max)?.color
    || (thresholds.length > 0 ? thresholds[thresholds.length - 1].color : fallbackColor);
  const trackColor = props.trackColor ? String(props.trackColor) : 'var(--apb-surface-alt)';

  const label = resolveAll(resolveI18n(props.label, t), row);
  const showPercent = asBool(props.showPercent, true);
  const percentText = `${Math.round(percent)}%`;

  if (String(props.variant || 'bar') === 'ring') {
    const size = asNumber(props.ringSize, 96);
    const thickness = asNumber(props.ringThickness, 10);
    const radius = (size - thickness) / 2;
    const circumference = 2 * Math.PI * radius;
    const dash = (percent / 100) * circumference;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            style={{ stroke: trackColor }}
            strokeWidth={thickness}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            style={{ stroke: color }}
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference - dash}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
          {showPercent && (
            <text
              x="50%"
              y="50%"
              dominantBaseline="central"
              textAnchor="middle"
              style={{ fontSize: `${Math.max(11, size / 5)}px`, fontWeight: 600, fontVariantNumeric: 'tabular-nums', fill: 'var(--apb-heading, #16181d)' }}
            >
              {percentText}
            </text>
          )}
        </svg>
        {label && <div style={{ fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>{label}</div>}
      </div>
    );
  }

  const barHeight = asNumber(props.barHeight, 10);

  return (
    <div style={{ width: '100%' }}>
      {(label || showPercent) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '5px' }}>
          <span style={{ fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>{label}</span>
          {showPercent && (
            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--apb-text, #4a5058)' }}>{percentText}</span>
          )}
        </div>
      )}
      <div
        style={{
          width: '100%',
          height: `${barHeight}px`,
          backgroundColor: trackColor,
          borderRadius: `${barHeight}px`,
          overflow: 'hidden'
        }}
      >
        <div
          style={{
            width: `${percent}%`,
            height: '100%',
            backgroundColor: color,
            borderRadius: `${barHeight}px`,
            transition: 'width 200ms ease'
          }}
        />
      </div>
    </div>
  );
};
