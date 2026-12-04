import React from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { ColorField, PropField, PropRow } from '../../../../../components/props';
import { rescaleStops } from '../../../components/renderers/ColorScaleRenderer';
import type { ColorRange, ColorStop } from '../../../shared/types';
import type { ColumnContext } from './columnContext';

export const DEFAULT_COLOR_STOPS: ColorStop[] = [
  { value: '0', color: '#1c7a52' },
  { value: '50', color: '#a2670f' },
  { value: '100', color: '#c02f2f' }
];

const normalizeStops = (stops: ColorStop[]): ColorStop[] =>
  stops
    .map(stop => ({ value: String(stop.value ?? ''), color: stop.color || '#1c7a52', label: stop.label }))
    .sort((a, b) => parseFloat(a.value || '0') - parseFloat(b.value || '0'));

/** Progress bar: value range and the two colours of the bar. */
export const ProgressFields: React.FC<{ ctx: ColumnContext }> = ({ ctx }) => {
  const { t } = useTranslation();
  const { config, update } = ctx;
  const range = (): ColorRange => ({
    min: config.colorRange?.min ?? '0',
    max: config.colorRange?.max ?? '100',
    startColor: config.colorRange?.startColor ?? '#1c7a52',
    endColor: config.colorRange?.endColor ?? '#c02f2f'
  });
  const updateRange = (partial: Partial<ColorRange>) => {
    const current = range();
    update({
      colorRange: {
        min: partial.min !== undefined ? String(partial.min) : current.min,
        max: partial.max !== undefined ? String(partial.max) : current.max,
        startColor: partial.startColor ?? current.startColor,
        endColor: partial.endColor ?? current.endColor
      }
    });
  };
  return (
    <>
      <p className="apb-prop-note">
        {t('props.renderer.progressHint', { defaultValue: 'Numbers are drawn as a progress bar. Values outside the range are clamped to min/max.' })}
      </p>
      <PropRow cols={2}>
        <PropField label={t('props.columns.min', { defaultValue: 'Min' })}>
          <input type="number" value={range().min} onChange={e => updateRange({ min: e.target.value })} />
        </PropField>
        <PropField label={t('props.columns.max', { defaultValue: 'Max' })}>
          <input type="number" value={range().max} onChange={e => updateRange({ max: e.target.value })} />
        </PropField>
      </PropRow>
      <PropRow cols={2}>
        {/* As before: two writes in a row - the stored progress colour and the range colour. */}
        <ColorField
          label={t('props.renderer.startColor', { defaultValue: 'Start colour' })}
          value={config.progressStartColor || range().startColor}
          onChange={colour => {
            const next = colour || '#1c7a52';
            update({ progressStartColor: next });
            updateRange({ startColor: next });
          }}
        />
        <ColorField
          label={t('props.renderer.endColor', { defaultValue: 'End colour' })}
          value={config.progressEndColor || range().endColor}
          onChange={colour => {
            const next = colour || '#c02f2f';
            update({ progressEndColor: next });
            updateRange({ endColor: next });
          }}
        />
      </PropRow>
    </>
  );
};

/** Colour scale: optional value range plus at least two colour stops. */
export const ColorScaleFields: React.FC<{ ctx: ColumnContext }> = ({ ctx }) => {
  const { t } = useTranslation();
  const { config, update } = ctx;
  const current = normalizeStops(config.colorStops || []);
  const shown = current.length ? current : DEFAULT_COLOR_STOPS;
  const effective = rescaleStops(
    shown.map(stop => ({ value: parseFloat(stop.value || '0'), color: stop.color })),
    parseFloat(config.colorScaleMin ?? ''),
    parseFloat(config.colorScaleMax ?? '')
  );
  const add = () => {
    const base = current.length ? [...current] : [...DEFAULT_COLOR_STOPS];
    const last = base.length ? parseFloat(base[base.length - 1].value || '0') : 0;
    update({ colorStops: normalizeStops([...base, { value: String(last + 10), color: '#1c7a52' }]) });
  };
  const change = (index: number, updates: Partial<ColorStop>) => {
    const stops = [...current];
    stops[index] = { ...stops[index], ...updates } as ColorStop;
    update({ colorStops: normalizeStops(stops) });
  };
  const remove = (index: number) => {
    const stops = [...current];
    stops.splice(index, 1);
    update({ colorStops: normalizeStops(stops) });
  };
  return (
    <>
      <p className="apb-prop-note">
        {t('props.renderer.colorScaleHint', { defaultValue: 'Cell values are shaded by threshold. At least two stops are required.' })}
      </p>
      <PropRow cols={2}>
        <PropField label={t('props.columns.lowerBound', { defaultValue: 'Lower bound' })}>
          <input
            type="number"
            value={config.colorScaleMin ?? ''}
            placeholder={t('props.columns.lowerBound', { defaultValue: 'Lower bound' })}
            onChange={e => update({ colorScaleMin: e.target.value })}
          />
        </PropField>
        <PropField label={t('props.columns.upperBound', { defaultValue: 'Upper bound' })}>
          <input
            type="number"
            value={config.colorScaleMax ?? ''}
            placeholder={t('props.columns.upperBound', { defaultValue: 'Upper bound' })}
            onChange={e => update({ colorScaleMax: e.target.value })}
          />
        </PropField>
      </PropRow>
      <p className="apb-prop-field__hint">
        {t('props.columns.colorScaleRangeHint', {
          defaultValue:
            'Empty = the stop values below are used as they are. With a range set (e.g. -20 to 40 for a temperature) the stops are stretched proportionally onto it, so values above 100 or below 0 no longer all end up at the first or last colour. Effective thresholds:'
        })}{' '}
        {effective.map((stop, index) => (
          <span key={index}>
            {index > 0 ? ', ' : ''}
            {Number.isFinite(stop.value) ? Math.round(stop.value * 100) / 100 : '?'}
          </span>
        ))}
      </p>
      <div>
        {shown.map((stop, index) => (
          <div key={`${stop.value}-${index}`} className="apb-grid-item">
            <div className="apb-grid-item__head">
              <span className="apb-grid-item__title">{t('props.columns.stopN', { defaultValue: 'Stop #{{n}}', n: index + 1 })}</span>
              <button
                type="button"
                className="apb-props-iconbutton"
                disabled={shown.length <= 2}
                onClick={() => remove(index)}
                aria-label={t('props.aggrid.removeStop', { defaultValue: 'Remove stop {{n}}', n: index + 1 })}
              >
                <Trash2 size={14} />
              </button>
            </div>
            <PropRow cols={2}>
              <PropField label={t('props.common.value', { defaultValue: 'Value' })}>
                <input type="number" value={stop.value} onChange={e => change(index, { value: e.target.value })} />
              </PropField>
              <ColorField
                label={t('props.common.color', { defaultValue: 'Colour' })}
                value={stop.color}
                onChange={colour => change(index, { color: colour })}
              />
            </PropRow>
          </div>
        ))}
      </div>
      <div>
        <button type="button" className="apb-grid-btn apb-prop-button" onClick={add}>
          <Plus size={14} aria-hidden="true" /> {t('props.renderer.addColorStop', { defaultValue: 'Add a colour stop' })}
        </button>
      </div>
    </>
  );
};

/** Badge: background and text colour. */
export const BadgeFields: React.FC<{ ctx: ColumnContext }> = ({ ctx }) => {
  const { t } = useTranslation();
  const { config, update } = ctx;
  return (
    <>
      <p className="apb-prop-note">{t('props.renderer.badgeHint', { defaultValue: 'Values are shown as a badge/tag.' })}</p>
      <PropRow cols={2}>
        <ColorField
          label={t('props.common.backgroundColor', { defaultValue: 'Background colour' })}
          value={config.badgeBgColor || ''}
          fallback="#dbe6f5"
          onChange={colour => update({ badgeBgColor: colour })}
        />
        <ColorField
          label={t('props.common.textColor', { defaultValue: 'Text colour' })}
          value={config.badgeTextColor || ''}
          fallback="#2f5ba8"
          onChange={colour => update({ badgeTextColor: colour })}
        />
      </PropRow>
    </>
  );
};
