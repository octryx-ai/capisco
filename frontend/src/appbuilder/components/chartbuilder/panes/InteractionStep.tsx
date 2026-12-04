import React from 'react';
import { useTranslation } from 'react-i18next';
import type { DatasetFields } from '../../../chartquery/types';
import type { BuilderCrossFilter, BuilderState, PointClick } from '../state';
import { useAppBuilderStore } from '../../../store';
import { typeInfo } from '../state';
import type { PageFilterOption } from '../pageFilters';
import { cleanQueryName } from '../apply';

interface Props {
  state: BuilderState;
  setState: (next: BuilderState) => void;
  fields: DatasetFields | null;
  pageFilters: PageFilterOption[];
  /** names of page queries that are not chart queries - the chart cannot take them */
  reservedNames: string[];
}

const INTERVALS = [0, 30000, 60000, 300000];

/**
 * Step 4 "Interaction": what a click on a point does (announce it as the page selection = cross filter, or show
 * the rows behind it), which columns the rows show, which page filters drive the chart, live refresh, query name.
 */
export const InteractionStep: React.FC<Props> = ({ state, setState, fields, pageFilters, reservedNames }) => {
  const { t } = useTranslation();
  const chart = typeInfo(state.type).widget === 'chart' || !!typeInfo(state.type).pointClick;
  const setClick = (pointClick: PointClick) => setState({ ...state, interaction: { ...state.interaction, pointClick } });
  const pageCross = useAppBuilderStore(s => s.settings?.crossFilter === 'on');
  const linked = [...new Set([state.time?.bind, ...state.filters.map(f => f.bind)].filter((b): b is string => !!b))];
  const nameTaken = reservedNames.includes(state.queryName);
  const intervalOf = (ms: number) =>
    ms === 0
      ? t('chartBuilder.off', { defaultValue: 'off' })
      : ms < 60000
        ? t('chartBuilder.interaction.seconds', { defaultValue: 'every {{n}} s', n: ms / 1000 })
        : t('chartBuilder.interaction.minutes', { defaultValue: 'every {{n}} min', n: ms / 60000 });

  return (
    <>
      <fieldset className="apb-cb-metric" style={{ margin: 0 }}>
        <legend className="apb-cb-lbl">{t('chartBuilder.interaction.click', { defaultValue: 'Click on a point' })}</legend>
        {!chart && (
          <p className="apb-cb-muted">{t('chartBuilder.interaction.clickChartOnly', { defaultValue: 'Point clicks are offered by the chart widget.' })}</p>
        )}
        {chart &&
          (
            [
              [
                '',
                pageCross
                  ? t('chartBuilder.interaction.clickPageDefault', { defaultValue: 'page default (filter the page)' })
                  : t('chartBuilder.interaction.clickNone', { defaultValue: 'nothing' })
              ],
              ...(pageCross
                ? [
                    [
                      'crossfilter',
                      t('chartBuilder.interaction.clickCrossfilter', {
                        defaultValue: 'filter the page - the other tiles narrow on the value, Alt+click shows the rows'
                      })
                    ]
                  ]
                : []),
              ['select', t('chartBuilder.interaction.clickSelect', { defaultValue: 'select it for the page (other tiles filter on it)' })],
              ['drill', t('chartBuilder.interaction.clickDrill', { defaultValue: 'show the rows behind it' })]
            ] as Array<[PointClick, string]>
          ).map(([value, label]) => (
            <label key={value || 'none'} className="apb-cb-check">
              <input type="radio" name="apb-cb-click" checked={state.interaction.pointClick === value} onChange={() => setClick(value)} />
              {label}
            </label>
          ))}
      </fieldset>

      <CrossFilterSettings state={state} setState={setState} fields={fields} />

      <DrillColumns state={state} setState={setState} fields={fields} />

      <p className="apb-cb-lbl">{t('chartBuilder.interaction.linked', { defaultValue: 'Linked page filters' })}</p>
      <p className="apb-cb-muted">
        {linked.length
          ? linked.join(', ')
          : t('chartBuilder.interaction.linkedNone', { defaultValue: 'None - link a filter or the time range to a page filter in step Data.' })}
      </p>

      <p className="apb-cb-lbl">{t('chartBuilder.interaction.live', { defaultValue: 'Live update' })}</p>
      <div className="apb-cb-row">
        <label className="apb-cb-field">
          {t('chartBuilder.interaction.refreshFrom', { defaultValue: 'The viewer picks it in' })}
          <select
            value={state.interaction.refreshFrom || ''}
            onChange={e => setState({ ...state, interaction: { ...state.interaction, refreshFrom: e.target.value || undefined } })}
          >
            <option value="">{t('chartBuilder.interaction.noFilter', { defaultValue: 'no page filter' })}</option>
            {pageFilters.map(f => (
              <option key={f.name} value={f.name}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        {!state.interaction.refreshFrom && (
          <label className="apb-cb-field">
            {t('chartBuilder.interaction.interval', { defaultValue: 'or fixed' })}
            <select
              value={String(state.interaction.refreshIntervalMs || 0)}
              onChange={e => setState({ ...state, interaction: { ...state.interaction, refreshIntervalMs: Number(e.target.value) || undefined } })}
            >
              {INTERVALS.map(ms => (
                <option key={ms} value={ms}>
                  {intervalOf(ms)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <label className="apb-cb-field">
        {t('chartBuilder.interaction.queryName', { defaultValue: 'Saved as page query' })}
        <input
          type="text"
          className="apb-prop-mono"
          value={state.queryName}
          onChange={e => setState({ ...state, queryName: cleanQueryName(e.target.value) })}
          aria-invalid={nameTaken || !state.queryName}
        />
      </label>
      {nameTaken && (
        <p className="apb-cb-error" role="alert">
          {t('chartBuilder.interaction.nameTaken', { defaultValue: 'An SQL query of this page has this name - choose another one.' })}
        </p>
      )}
    </>
  );
};

interface PartProps {
  state: BuilderState;
  setState: (next: BuilderState) => void;
  fields: DatasetFields | null;
}

/** The chart's part in the page cross-filter: what a click sends, whether the other tiles filter it (page setting on only). */
export const CrossFilterSettings: React.FC<PartProps> = ({ state, setState, fields }) => {
  const { t } = useTranslation();
  const pageCross = useAppBuilderStore(s => s.settings?.crossFilter === 'on');
  const cf: BuilderCrossFilter = state.interaction.crossFilter || { emit: '', fields: [], receive: '', ignore: [], map: '' };
  const setCf = (patch: Partial<BuilderCrossFilter>) => setState({ ...state, interaction: { ...state.interaction, crossFilter: { ...cf, ...patch } } });
  // a personal value is only ever counted - never a cross-filter key (the server refuses it as well)
  const plainFields = (fields?.fields || []).filter(f => !f.personal);
  const autoFields = [state.x?.column, ...state.groupBy].filter((f): f is string => !!f);
  const toggleIn = (list: string[], name: string, on: boolean) => (on ? [...list.filter(n => n !== name), name] : list.filter(n => n !== name));
  return (
    <>
      {pageCross && (
        <fieldset className="apb-cb-metric" style={{ margin: 0 }}>
          <legend className="apb-cb-lbl">{t('chartBuilder.interaction.crossFilter', { defaultValue: 'Cross-filter of the page' })}</legend>
          <label className="apb-cb-field">
            {t('crossFilter.widget.emit', { defaultValue: 'A click sends' })}
            <select value={cf.emit} onChange={e => setCf({ emit: e.target.value as BuilderCrossFilter['emit'] })}>
              <option value="">
                {autoFields.length
                  ? t('crossFilter.widget.emitAutoFields', { defaultValue: 'automatically: {{fields}}', fields: autoFields.join(', ') })
                  : t('crossFilter.widget.emitAuto', { defaultValue: 'automatically (x and split of the clicked point)' })}
              </option>
              <option value="fields">{t('crossFilter.widget.emitFields', { defaultValue: 'these fields (also a selected table row)' })}</option>
              <option value="off">{t('crossFilter.widget.emitOff', { defaultValue: 'nothing' })}</option>
            </select>
          </label>
          {cf.emit === 'fields' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 140, overflowY: 'auto' }}>
              {plainFields.map(f => (
                <label key={f.name} className="apb-cb-check">
                  <input
                    type="checkbox"
                    checked={cf.fields.includes(f.name)}
                    onChange={e => setCf({ fields: toggleIn(cf.fields, f.name, e.target.checked) })}
                  />
                  {f.label || f.name}
                </label>
              ))}
            </div>
          )}
          <label className="apb-cb-check">
            <input type="checkbox" checked={cf.receive !== 'off'} onChange={e => setCf({ receive: e.target.checked ? '' : 'off' })} />
            {t('chartBuilder.interaction.crossReceive', { defaultValue: 'filtered by the other tiles (fields of the same name)' })}
          </label>
          {cf.receive !== 'off' && (
            <>
              <p className="apb-cb-muted">{t('chartBuilder.interaction.crossIgnore', { defaultValue: 'Not filtered on:' })}</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 10px', maxHeight: 110, overflowY: 'auto' }}>
                {plainFields.map(f => (
                  <label key={f.name} className="apb-cb-check">
                    <input
                      type="checkbox"
                      checked={cf.ignore.includes(f.name)}
                      onChange={e => setCf({ ignore: toggleIn(cf.ignore, f.name, e.target.checked) })}
                    />
                    {f.label || f.name}
                  </label>
                ))}
              </div>
              <label className="apb-cb-field">
                {t('crossFilter.widget.map', { defaultValue: 'Other field names (page field = own field)' })}
                <input
                  type="text"
                  className="apb-prop-mono"
                  placeholder="customer_name = customer"
                  value={cf.map}
                  onChange={e => setCf({ map: e.target.value })}
                />
              </label>
            </>
          )}
        </fieldset>
      )}
    </>
  );
};

/** The columns of the rows behind a point (drill), for a click that shows them. */
export const DrillColumns: React.FC<PartProps> = ({ state, setState, fields }) => {
  const { t } = useTranslation();
  const drillColumns = new Set(state.drill.columns);
  return (
    <>
      {(state.interaction.pointClick === 'drill' || state.interaction.pointClick === 'crossfilter') && (
        <>
          <p className="apb-cb-lbl">{t('chartBuilder.interaction.drillColumns', { defaultValue: 'Columns of the rows' })}</p>
          <p className="apb-cb-muted">
            {t('chartBuilder.interaction.drillColumnsHint', { defaultValue: 'None chosen = all active fields. Personal data is shown masked.' })}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 180, overflowY: 'auto' }}>
            {(fields?.fields || []).map(f => (
              <label key={f.name} className="apb-cb-check">
                <input
                  type="checkbox"
                  checked={drillColumns.has(f.name)}
                  onChange={e =>
                    setState({
                      ...state,
                      drill: { ...state.drill, columns: e.target.checked ? [...state.drill.columns, f.name] : state.drill.columns.filter(c => c !== f.name) }
                    })
                  }
                />
                {f.label || f.name}
              </label>
            ))}
          </div>
          <label className="apb-cb-field">
            {t('chartBuilder.interaction.drillLimit', { defaultValue: 'At most rows' })}
            <input
              type="number"
              min={1}
              max={500}
              placeholder="100"
              value={state.drill.limit ?? ''}
              onChange={e => setState({ ...state, drill: { ...state.drill, limit: e.target.value ? Number(e.target.value) : undefined } })}
            />
          </label>
        </>
      )}
    </>
  );
};
