import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { ComponentRenderProps } from '../registry';
import { resolveAll, resolveI18n } from '../../utils/textResolve';
import { resolveIcon } from '../../utils/AppIcon';
import { usePageQuery } from '../../hooks/usePageData';
import { aggregate } from '../../utils/aggregate';
import { formatBySpec, parseFormatSpec } from '../../viz/seriesFormat';
import { columnsOf, formatOf } from '../vizkit/columns';
import { uiLocale } from '../../../utils/intlLocale';
import { useVizTheme } from '../../viz';
import { trendSeries } from '../bignumber/trendSeries';
import { TrendSparkline } from '../bignumber/TrendSparkline';
import { optionalCaption } from '../widgetSummary';

/**
 * KPI tile (label, value, unit, optional trend and icon) whose value comes from properties.value or from a named page
 * query's valueField, optionally aggregated with properties.agg over all rows. density 'compact' draws one slim line,
 * format applies the chart format vocabulary (percent:2, currency:EUR, duration:ms ...) and a history column draws the
 * same sparkline as bignumber.
 */

const asBool = (value: any, fallback: boolean): boolean => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  return String(value).toLowerCase() === 'true';
};

const formatNumber = (text: string, decimals: any): string => {
  const raw = String(text).trim();
  if (!raw) return raw;
  const n = Number(raw);
  if (!Number.isFinite(n)) return raw;
  const d = Number(decimals);
  if (!Number.isFinite(d) || String(decimals).trim() === '') {
    if (Number.isInteger(n) && Math.abs(n) >= 1000) {
      return new Intl.NumberFormat(uiLocale(), { maximumFractionDigits: 0 }).format(n);
    }
    return raw;
  }
  return n.toFixed(Math.max(0, Math.min(10, Math.trunc(d))));
};

export const StatComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const theme = useVizTheme();
  const props = component.properties || {};

  const queryName = props.queryName ? String(props.queryName) : '';
  const query = usePageQuery(queryName || null);
  const row = query.exists ? query.row : null;

  const label = resolveAll(resolveI18n(props.label, t), row) || (editMode ? t('widget.stat.placeholderLabel', { defaultValue: 'Key figure' }) : '');

  const valueField = props.valueField ? String(props.valueField) : '';
  const agg = props.agg ? String(props.agg) : 'first';
  let valueText = '';
  if (query.exists && agg !== 'first' && (valueField || agg === 'count')) {
    const total = query.loading && query.data.length === 0 ? null : aggregate(query.data, valueField, agg);
    valueText = total === null ? '' : String(total);
  } else if (query.exists && valueField && row && row[valueField] !== undefined && row[valueField] !== null) {
    valueText = String(row[valueField]);
  } else {
    valueText = resolveAll(resolveI18n(props.value, t), row);
  }
  const spec = parseFormatSpec(formatOf(columnsOf(query), valueField, props.format));
  valueText =
    spec && valueText.trim() !== '' && Number.isFinite(Number(valueText))
      ? formatBySpec(Number(valueText), spec, () => valueText)
      : formatNumber(valueText, props.decimals);
  if (!valueText && editMode) valueText = '1 234';

  const unit = resolveAll(resolveI18n(props.unit, t), row);
  const description = optionalCaption(resolveI18n(props.description, t));
  const historyField = props.historyField ? String(props.historyField) : '';
  const { series } = useMemo(
    () => trendSeries(query.exists ? query.data : [], historyField, String(props.timeField || ''), agg),
    [query.exists, query.data, historyField, props.timeField, agg]
  );
  const sparkShown = asBool(props.showSparkline, true) && series.length >= 2;

  const trendField = props.trendField ? String(props.trendField) : '';
  let trendText = '';
  if (query.exists && trendField && row && row[trendField] !== undefined && row[trendField] !== null) {
    trendText = String(row[trendField]);
  } else {
    trendText = resolveAll(props.trend, row);
  }
  trendText = trendText.trim();
  const trendNumber = Number(trendText.replace(/[%+\s]/g, ''));
  const hasTrend = trendText.length > 0 && Number.isFinite(trendNumber);
  const trendUp = trendNumber > 0;
  const invert = asBool(props.invertTrendColor, false);
  const trendPositive = trendUp !== invert;
  const trendColor =
    trendNumber === 0
      ? 'var(--apb-muted, #656c7a)'
      : trendPositive
        ? 'var(--cs-ok-ink, var(--cs-ok, #1c7a52))'
        : 'var(--cs-danger-ink, var(--cs-danger, #c02f2f))';
  const trendBg =
    trendNumber === 0
      ? 'var(--apb-surface-sunken, rgba(127,127,127,0.1))'
      : trendPositive
        ? 'var(--cs-ok-soft, rgba(35,133,81,0.12))'
        : 'var(--cs-danger-soft, rgba(205,66,70,0.12))';
  const trendSuffix = props.trendSuffix !== undefined ? String(props.trendSuffix) : '%';

  const resolved = resolveIcon(props.icon ? String(props.icon) : '');
  const IconComponent = resolved.Component;
  const rawIconColor = props.iconColor ? String(props.iconColor).trim() : '';
  const iconColor = !rawIconColor || rawIconColor.toLowerCase() === '#2f5ba8' ? 'var(--cs-accent, #2d72d2)' : rawIconColor;
  const rawValueColor = props.valueColor ? String(props.valueColor).trim() : '';
  // Legacy default #16181d was unreadable in Dark Mode — map to theme heading token
  const resolvedValueColor = !rawValueColor || rawValueColor.toLowerCase() === '#16181d' ? 'var(--apb-heading, #16181d)' : rawValueColor;

  const clickEvent = props.clickEvent ? String(props.clickEvent) : '';
  const clickable = !editMode && !!clickEvent;

  const handleClick = () => {
    if (!clickable) return;
    document.dispatchEvent(
      new CustomEvent(clickEvent, {
        detail: {
          componentId: component.id,
          action: props.clickAction ? String(props.clickAction) : '',
          label,
          value: valueText,
          target: component.id
        }
      })
    );
  };

  const align = String(props.align || 'left');
  const shownValue = query.loading && !valueText ? '...' : valueText || '-';
  const customFontSizePx =
    props.valueSize === 'custom' && Number(props.fontSizePx) > 0 ? Math.max(10, Math.min(72, Math.round(Number(props.fontSizePx)))) : null;
  const valueSizeClass =
    props.valueSize === 'sm' || props.valueSize === 'md' || props.valueSize === 'lg'
      ? `apb-stat-value--${props.valueSize}`
      : customFontSizePx
        ? 'apb-stat-value--custom'
        : '';
  const customSizeVar = customFontSizePx ? ({ '--apb-stat-font-size': `${customFontSizePx}px` } as React.CSSProperties) : undefined;

  /*
   * density 'compact': one slim line - icon, label, value - for a strip of
   * counters above a list, where the list should start high on the page.
   * Same content, a third of the height; the label is cut with an ellipsis and stays readable on hover.
   */
  if (props.density === 'compact') {
    return (
      <div
        onClick={handleClick}
        title={query.error ? String(query.error) : `${label}: ${shownValue}${unit ? ' ' + unit : ''}${description ? ` - ${description}` : ''}`}
        style={{
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '4px',
          padding: '8px 12px',
          backgroundColor: 'var(--apb-surface, #ffffff)',
          border: '1px solid var(--apb-border, #e8e9ec)',
          borderRadius: 'var(--apb-radius)',
          cursor: clickable ? 'pointer' : 'default'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', minWidth: 0 }}>
          {IconComponent &&
            (resolved.source === 'lucide' ? (
              <IconComponent size={13} color={iconColor} style={{ flexShrink: 0, marginTop: '2px' }} />
            ) : (
              <IconComponent size={13} style={{ color: iconColor, flexShrink: 0, marginTop: '2px' }} />
            ))}
          <span
            style={{
              flex: 1,
              minWidth: 0,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              lineHeight: 1.25,
              fontSize: '11px',
              fontWeight: 500,
              color: 'var(--apb-muted, #656c7a)',
              letterSpacing: '0.01em'
            }}
          >
            {label}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', minWidth: 0 }}>
          <span
            className={valueSizeClass || undefined}
            style={{
              ...(customSizeVar || {}),
              fontSize: valueSizeClass ? undefined : '18px',
              fontWeight: 600,
              lineHeight: 1.2,
              fontVariantNumeric: 'tabular-nums',
              color: query.error ? 'var(--cs-danger-ink, #c02f2f)' : resolvedValueColor
            }}
          >
            {query.error ? '!' : shownValue}
          </span>
          {unit && <span style={{ flexShrink: 0, fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>{unit}</span>}
          {hasTrend && (
            <span style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: '2px', color: trendColor, fontSize: '11px' }}>
              {trendNumber !== 0 && (trendUp ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />)}
              {trendNumber > 0 ? '+' : ''}
              {trendNumber}
              {trendSuffix}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={handleClick}
      style={{
        width: '100%',
        // with a sparkline the tile fills a fixed-height cell, so the line can shrink to the room that is left
        height: sparkShown ? '100%' : undefined,
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        justifyContent: align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'space-between',
        gap: '12px',
        padding: '14px 16px',
        backgroundColor: 'var(--apb-surface, #ffffff)',
        color: 'var(--apb-text, #4a5058)',
        border: '1px solid var(--apb-border, #e8e9ec)',
        borderRadius: 'var(--apb-radius)',
        cursor: clickable ? 'pointer' : 'default',
        transition: 'border-color 0.12s ease'
      }}
    >
      <div
        style={{
          minWidth: 0,
          textAlign: align === 'right' ? 'right' : align === 'center' ? 'center' : 'left',
          ...(sparkShown
            ? { flex: 1, alignSelf: 'stretch', minHeight: 0, display: 'flex', flexDirection: 'column' as const, justifyContent: 'center' }
            : {})
        }}
      >
        <div
          style={{
            fontSize: '11px',
            fontWeight: 600,
            color: 'var(--apb-muted, #656c7a)',
            // uppercaseLabel 'false' keeps the label as written, like the bignumber tile
            ...(String(props.uppercaseLabel ?? 'true') !== 'false' ? { textTransform: 'uppercase' as const, letterSpacing: '0.06em' } : {})
          }}
        >
          {label}
        </div>
        {description && (
          <div
            title={description}
            style={{ fontSize: '11px', lineHeight: 1.3, color: 'var(--apb-muted, #656c7a)', marginTop: '1px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
          >
            {description}
          </div>
        )}
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            gap: '6px',
            marginTop: '6px',
            justifyContent: align === 'right' ? 'flex-end' : align === 'center' ? 'center' : 'flex-start'
          }}
        >
          <span
            className={valueSizeClass || undefined}
            style={{
              ...(customSizeVar || {}),
              fontSize: valueSizeClass ? undefined : '24px',
              fontWeight: 600,
              letterSpacing: '-0.02em',
              fontVariantNumeric: 'tabular-nums',
              lineHeight: 1.15,
              color: resolvedValueColor
            }}
          >
            {shownValue}
          </span>
          {unit && <span style={{ fontSize: '12px', fontWeight: 500, color: 'var(--apb-muted, #656c7a)' }}>{unit}</span>}
        </div>
        {hasTrend && (
          <div
            style={{
              display: 'inline-flex',
              alignSelf: align === 'right' ? 'flex-end' : align === 'center' ? 'center' : 'flex-start',
              alignItems: 'center',
              gap: '3px',
              marginTop: '6px',
              padding: '2px 6px',
              borderRadius: 'var(--apb-radius-sm)',
              backgroundColor: trendBg,
              color: trendColor,
              fontSize: '11px',
              fontWeight: 600,
              fontVariantNumeric: 'tabular-nums'
            }}
          >
            {trendNumber !== 0 && (trendUp ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />)}
            <span>
              {trendNumber > 0 ? '+' : ''}
              {trendNumber}
              {trendSuffix}
            </span>
          </div>
        )}
        {sparkShown && <TrendSparkline series={series} theme={theme} ariaLabel={t('widget.bignumber.history', { defaultValue: 'History' })} marginTop={6} />}
        {query.error && <div style={{ fontSize: '11px', color: 'var(--cs-danger, #c02f2f)', marginTop: '4px' }}>{query.error}</div>}
      </div>

      {IconComponent && (
        <div
          style={{
            flexShrink: 0,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 36,
            height: 36,
            borderRadius: 'var(--apb-radius-sm)',
            backgroundColor: 'var(--cs-accent-soft, rgba(45,114,210,0.12))',
            color: iconColor,
            lineHeight: 1
          }}
        >
          {resolved.source === 'lucide' ? <IconComponent size={18} color="currentColor" /> : <IconComponent size={18} style={{ color: 'currentColor' }} />}
        </div>
      )}
    </div>
  );
};
