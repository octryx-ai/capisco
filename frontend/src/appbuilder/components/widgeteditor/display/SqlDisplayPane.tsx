import React from 'react';
import { useTranslation } from 'react-i18next';
import { bignumberChoice, bignumberProps, choiceOf, formatTextOf } from '../../../viz/numberChoice';
import { NumberFormatField } from './NumberFormatField';
import { ChartLookOptions, ClickOptions, ColourOptions } from './LookOptions';

interface Props {
  widgetType: string;
  /** the widget's properties as they will be applied (current + changes) */
  props: Record<string, any>;
  setProps: (patch: Record<string, string>) => void;
  /** columns of the query's rows (test run or the page's current answer) */
  columns: string[];
  title: string;
  setTitle: (title: string) => void;
}

const CHART_TYPES = ['bar', 'barStacked', 'line', 'area', 'pie'];

const list = (raw: unknown): string[] =>
  String(raw || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

/**
 * "Display" of a tile on hand-written SQL (or another source): the widget's own properties - which column is
 * the x, which are the values, the number format, colours, click. There is no description to build from, so the
 * columns are chosen from the rows the query returns.
 */
export const SqlDisplayPane: React.FC<Props> = ({ widgetType, props, setProps, columns, title, setTitle }) => {
  const { t } = useTranslation();
  const look: Record<string, string> = Object.fromEntries(Object.entries(props).map(([k, v]) => [k, v === undefined || v === null ? '' : String(v)]));
  const setLook = (key: string, value: string) => setProps({ [key]: value });
  const known = (value: unknown) => [...new Set([...columns, ...list(value)])];
  const chartType = String(props.chartType || 'bar');
  const typeValue = chartType === 'bar' && String(props.stacked) === 'true' ? 'barStacked' : chartType;
  const typeText: Record<string, string> = {
    bar: t('chartBuilder.type.bar', { defaultValue: 'Bars' }),
    barStacked: t('chartBuilder.type.barStacked', { defaultValue: 'Stacked' }),
    line: t('chartBuilder.type.line', { defaultValue: 'Line' }),
    area: t('chartBuilder.type.area', { defaultValue: 'Area' }),
    pie: t('chartBuilder.type.pie', { defaultValue: 'Pie' })
  };
  const columnSelect = (key: string, label: string, empty: string) => (
    <label className="apb-cb-field">
      {label}
      <select value={String(props[key] || '')} onChange={e => setProps({ [key]: e.target.value })}>
        <option value="">{empty}</option>
        {known(props[key]).map(c => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
    </label>
  );
  const values = list(props.yFields);

  return (
    <>
      <span className="apb-cb-lbl">{t('widgetEditor.display.title', { defaultValue: 'Display' })}</span>
      {widgetType === 'chart' && (
        <label className="apb-cb-field">
          {t('widgetEditor.display.chartType', { defaultValue: 'Chart type' })}
          <select
            value={CHART_TYPES.includes(typeValue) ? typeValue : chartType}
            onChange={e => setProps(e.target.value === 'barStacked' ? { chartType: 'bar', stacked: 'true' } : { chartType: e.target.value, stacked: 'false' })}
          >
            {CHART_TYPES.map(c => (
              <option key={c} value={c}>
                {typeText[c]}
              </option>
            ))}
            {!CHART_TYPES.includes(typeValue) && <option value={chartType}>{chartType}</option>}
          </select>
        </label>
      )}
      <label className="apb-cb-field">
        {t('widgetEditor.display.tileTitle', { defaultValue: 'Title' })}
        <input type="text" value={title} onChange={e => setTitle(e.target.value)} />
      </label>

      <span className="apb-cb-lbl">{t('widgetEditor.display.columns', { defaultValue: 'Columns' })}</span>
      {!columns.length && (
        <p className="apb-cb-muted">
          {t('widgetEditor.display.columnsAfterTest', { defaultValue: 'The columns appear once the query has returned rows ("Test").' })}
        </p>
      )}
      {widgetType === 'chart' && (
        <>
          {columnSelect('xField', t('widgetEditor.display.xColumn', { defaultValue: 'Along the axis' }), '—')}
          {chartType !== 'pie' &&
            columnSelect(
              'seriesField',
              t('widgetEditor.display.seriesColumn', { defaultValue: 'Colour by (one series per value)' }),
              t('widgetEditor.display.none', { defaultValue: 'none' })
            )}
          {props.seriesField ? (
            columnSelect('valueField', t('widgetEditor.display.valueColumn', { defaultValue: 'Value' }), '—')
          ) : (
            <fieldset className="apb-we-fieldset">
              <legend className="apb-cb-field">{t('widgetEditor.display.valueColumns', { defaultValue: 'Values' })}</legend>
              {known(props.yFields)
                .filter(c => c !== props.xField)
                .map(c => (
                  <label key={c} className="apb-cb-check">
                    <input
                      type="checkbox"
                      checked={values.includes(c)}
                      onChange={e => setProps({ yFields: (e.target.checked ? [...values, c] : values.filter(v => v !== c)).join(',') })}
                    />
                    {c}
                  </label>
                ))}
            </fieldset>
          )}
        </>
      )}
      {(widgetType === 'bignumber' || widgetType === 'stat') &&
        columnSelect('valueField', t('widgetEditor.display.valueColumn', { defaultValue: 'Value' }), '—')}
      {widgetType !== 'chart' && widgetType !== 'bignumber' && widgetType !== 'stat' && (
        <p className="apb-cb-muted">
          {widgetType === 'aggrid'
            ? t('widgetEditor.display.tableColumns', {
                defaultValue: 'The table shows every column of the query; titles, order and formats are in its properties panel.'
              })
            : t('widgetEditor.display.panelColumns', { defaultValue: "Which column feeds which part is set in the tile's properties panel." })}
        </p>
      )}

      {widgetType === 'stat' && (
        <NumberFormatField idPrefix="apb-we-num" value={choiceOf(props.format)} onChange={c => setProps({ format: formatTextOf(c) })} />
      )}
      {widgetType === 'bignumber' && (
        <NumberFormatField
          idPrefix="apb-we-num"
          value={bignumberChoice(props)}
          onChange={c => {
            const next = bignumberProps(c);
            // a currency code the choice wrote goes again when another format is chosen; a unit typed by hand stays
            const unit = next.unit ?? (bignumberChoice(props).kind === 'currency' ? '' : String(props.unit ?? ''));
            setProps({ format: next.format, decimals: next.decimals, unit });
          }}
        />
      )}
      {widgetType === 'chart' && (
        <NumberFormatField idPrefix="apb-we-num" withNumber={false} value={choiceOf(props.yFormat)} onChange={c => setProps({ yFormat: formatTextOf(c) })} />
      )}

      <ColourOptions widget={widgetType} chartType={chartType} look={look} setLook={setLook} />
      <span className="apb-cb-lbl">{t('widgetEditor.display.interaction', { defaultValue: 'Interaction' })}</span>
      {/* rows behind a point exist for queries built from fields only */}
      <ClickOptions
        widget={widgetType}
        look={look}
        setLook={setLook}
        clickable={widgetType === 'chart'}
        drill={false}
        click={String(props.pointClick || '')}
        setClick={v => setProps({ pointClick: v })}
      />
      <details className="apb-we-details">
        <summary>{t('widgetEditor.display.moreOptions', { defaultValue: 'More options' })}</summary>
        <div className="apb-we-details__body">
          <ChartLookOptions widget={widgetType} chartType={chartType} look={look} setLook={setLook} stacked={String(props.stacked) === 'true'} />
          {widgetType === 'chart' && (
            <div className="apb-cb-row">
              <label className="apb-cb-field">
                {t('chartBuilder.axes.xTitle', { defaultValue: 'Title of the x axis' })}
                <input type="text" value={look.xAxisLabel || ''} onChange={e => setLook('xAxisLabel', e.target.value)} />
              </label>
              <label className="apb-cb-field">
                {t('chartBuilder.axes.yTitle', { defaultValue: 'Title of the y axis' })}
                <input type="text" value={look.yAxisLabel || ''} onChange={e => setLook('yAxisLabel', e.target.value)} />
              </label>
            </div>
          )}
          <p className="apb-cb-muted">{t('widgetEditor.display.panelHint', { defaultValue: 'Further settings of this tile are in its properties panel.' })}</p>
        </div>
      </details>
    </>
  );
};
