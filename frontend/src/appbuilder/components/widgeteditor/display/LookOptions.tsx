import React from 'react';
import { useTranslation } from 'react-i18next';
import { useAppBuilderStore } from '../../../store';

/**
 * Display settings every chart tile has, written as the widget's own properties (the keys the chart widget reads,
 * modules/chart/chartOptions.ts) - the same in "by fields" and in SQL mode.
 */

export interface LookProps {
  /** the widget the tile is: chart, bignumber, stat, aggrid, ... */
  widget: string;
  /** chart type of a chart widget: bar, line, area, pie */
  chartType?: string;
  look: Record<string, string>;
  setLook: (key: string, value: string) => void;
}

const on = (look: Record<string, string>, key: string, fallback: boolean) => (look[key] === undefined || look[key] === '' ? fallback : look[key] !== 'false');

/** Colours: one colour per value on the whole page, or by position; an own list for those who want it. */
export const ColourOptions: React.FC<LookProps> = ({ widget, look, setLook }) => {
  const { t } = useTranslation();
  if (widget !== 'chart') return null;
  return (
    <>
      <label className="apb-cb-field">
        {t('widgetEditor.display.colours', { defaultValue: 'Colours' })}
        <select value={look.colorScheme === 'stable' ? 'stable' : ''} onChange={e => setLook('colorScheme', e.target.value)}>
          <option value="stable">{t('widgetEditor.display.coloursStable', { defaultValue: 'same colour per value on the page' })}</option>
          <option value="">{t('widgetEditor.display.coloursOrder', { defaultValue: 'by order' })}</option>
        </select>
      </label>
      <label className="apb-cb-field">
        {t('widgetEditor.display.ownColours', { defaultValue: 'Own colours (optional, comma list)' })}
        <input type="text" value={look.colors || ''} placeholder="#2f5ba8, #1c7a52" onChange={e => setLook('colors', e.target.value)} />
      </label>
    </>
  );
};

/** What a click on a point does, and the export menu. */
export const ClickOptions: React.FC<LookProps & { click: string; setClick: (value: string) => void; drill: boolean; clickable: boolean }> = ({
  widget,
  look,
  setLook,
  click,
  setClick,
  drill,
  clickable
}) => {
  const { t } = useTranslation();
  const pageCross = useAppBuilderStore(s => s.settings?.crossFilter === 'on');
  return (
    <>
      {clickable && (
        <label className="apb-cb-field">
          {t('widgetEditor.display.click', { defaultValue: 'Click on a value' })}
          <select value={click} onChange={e => setClick(e.target.value)}>
            <option value="">
              {pageCross
                ? t('widgetEditor.display.clickPage', { defaultValue: 'as the page says (filters the page)' })
                : t('widgetEditor.display.clickNothing', { defaultValue: 'does nothing' })}
            </option>
            {pageCross && <option value="crossfilter">{t('widgetEditor.display.clickFilter', { defaultValue: 'filters the page' })}</option>}
            <option value="select">{t('widgetEditor.display.clickSelect', { defaultValue: 'selects it for the page' })}</option>
            {(drill || click === 'drill') && (
              <option value="drill">{t('widgetEditor.display.clickDrill', { defaultValue: 'shows the rows behind it' })}</option>
            )}
          </select>
        </label>
      )}
      {widget === 'chart' && (
        <label className="apb-cb-check">
          <input type="checkbox" checked={look.exportMenu === 'true'} onChange={e => setLook('exportMenu', e.target.checked ? 'true' : '')} />
          {t('widgetEditor.display.export', { defaultValue: 'Export as image, CSV, Excel' })}
        </label>
      )}
    </>
  );
};

/** Legend, grid, height, line, stacking, ring, values, zoom - folded under "More options". */
export const ChartLookOptions: React.FC<LookProps & { stacked?: boolean }> = ({ widget, chartType, look, setLook, stacked }) => {
  const { t } = useTranslation();
  if (widget !== 'chart') return null;
  const toggle = (key: string, fallback: boolean, text: string) => (
    <label className="apb-cb-check">
      <input type="checkbox" checked={on(look, key, fallback)} onChange={e => setLook(key, e.target.checked ? 'true' : 'false')} />
      {text}
    </label>
  );
  return (
    <>
      <div className="apb-cb-row">
        {toggle('showLegend', true, t('chartBuilder.look.legend', { defaultValue: 'Legend' }))}
        {toggle('showGrid', true, t('chartBuilder.look.grid', { defaultValue: 'Grid' }))}
      </div>
      <label className="apb-cb-field">
        {t('chartBuilder.look.height', { defaultValue: 'Height (px)' })}
        <input
          type="number"
          min={100}
          max={600}
          value={look.chartHeight || ''}
          placeholder={t('chartBuilder.auto', { defaultValue: 'auto' })}
          onChange={e => setLook('chartHeight', e.target.value)}
        />
      </label>
      {(chartType === 'line' || chartType === 'area') && (
        <label className="apb-cb-field">
          {t('chartBuilder.look.line', { defaultValue: 'Line' })}
          <select
            value={look.lineInterpolation === 'linear' ? 'linear' : look.lineInterpolation === 'step' ? 'step' : 'monotone'}
            onChange={e => setLook('lineInterpolation', e.target.value)}
          >
            <option value="monotone">{t('chartBuilder.look.smooth', { defaultValue: 'smoothed' })}</option>
            <option value="linear">{t('chartBuilder.look.linear', { defaultValue: 'straight' })}</option>
            <option value="step">{t('widgetEditor.display.step', { defaultValue: 'steps' })}</option>
          </select>
        </label>
      )}
      {stacked && (
        <label className="apb-cb-check">
          <input type="checkbox" checked={look.stackMode === 'expand'} onChange={e => setLook('stackMode', e.target.checked ? 'expand' : '')} />
          {t('chartBuilder.look.stack100', { defaultValue: '100 % stacked' })}
        </label>
      )}
      {chartType === 'pie' && (
        <label className="apb-cb-check">
          <input type="checkbox" checked={look.pieVariant === 'donut'} onChange={e => setLook('pieVariant', e.target.checked ? 'donut' : '')} />
          {t('chartBuilder.look.donut', { defaultValue: 'Ring with the total in the middle' })}
        </label>
      )}
      <label className="apb-cb-field">
        {t('chartBuilder.look.valueLabels', { defaultValue: 'Values on the chart' })}
        <select value={look.valueLabels || ''} onChange={e => setLook('valueLabels', e.target.value)}>
          <option value="">{t('chartBuilder.off', { defaultValue: 'off' })}</option>
          <option value="all">{t('chartBuilder.look.valuesAll', { defaultValue: 'every point' })}</option>
          <option value="last">{t('chartBuilder.look.valuesLast', { defaultValue: 'last point' })}</option>
        </select>
      </label>
      {chartType !== 'pie' && (
        <label className="apb-cb-check">
          <input type="checkbox" checked={look.zoom === 'brush'} onChange={e => setLook('zoom', e.target.checked ? 'brush' : '')} />
          {t('chartBuilder.look.zoom', { defaultValue: 'Zoom with a range slider' })}
        </label>
      )}
    </>
  );
};
