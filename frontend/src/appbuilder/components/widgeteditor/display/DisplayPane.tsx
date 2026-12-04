import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DatasetFields } from '../../../chartquery/types';
import type { BuilderState, BuilderTypeId, PointClick } from '../../chartbuilder/state';
import { TYPES, typeInfo } from '../../chartbuilder/state';
import { setType } from '../../chartbuilder/actions';
import { typeLabels } from '../../chartbuilder/texts';
import { TYPE_ICONS } from '../../chartbuilder/panes/ChartStep';
import { AxesTab } from '../../chartbuilder/panes/AxesTab';
import { CrossFilterSettings, DrillColumns } from '../../chartbuilder/panes/InteractionStep';
import { choiceOf, formatTextOf } from '../../../viz/numberChoice';
import { NumberFormatField } from './NumberFormatField';
import { ChartLookOptions, ClickOptions, ColourOptions } from './LookOptions';
import { TypeSuggestions } from '../suggest/TypeSuggestions';

/** The types shown first; "more" opens every type the chart builder knows. */
const FEATURED: BuilderTypeId[] = ['bar', 'line', 'area', 'barStacked', 'pie', 'treemap', 'table', 'bignumber', 'stat'];

interface Props {
  state: BuilderState;
  setState: (s: BuilderState) => void;
  fields: DatasetFields | null;
  /** the widget type the tile has now (a type change says it changes the widget) */
  widgetType: string;
  /** a new tile: the displays that fit the chosen fields, shown above the full list */
  suggestions?: { types: BuilderTypeId[]; pick: (type: BuilderTypeId) => void };
}

/**
 * "Display" of a tile built from fields: how it looks (type, title, number format, colours), what a click does,
 * and further options folded away. Everything writes the chart builder's state; the widget properties follow from
 * it on "Apply" (chartbuilder/widgetProps.ts).
 */
export const FieldsDisplayPane: React.FC<Props> = ({ state, setState, fields, widgetType, suggestions }) => {
  const { t } = useTranslation();
  const types = typeLabels(t);
  const info = typeInfo(state.type);
  const [all, setAll] = useState(!FEATURED.includes(state.type));
  const shown = all ? TYPES.map(x => x.id) : FEATURED;
  const look = state.look;
  const setLook = (key: string, value: string) => setState({ ...state, look: { ...look, [key]: value } });
  const firstFormat = state.metrics[0]?.format || (state.metrics[0]?.metric ? fields?.metrics.find(m => m.name === state.metrics[0].metric)?.format || '' : '');
  const chartType = state.type === 'barStacked' ? 'bar' : state.type;
  const clickable = info.widget === 'chart' || !!info.pointClick;

  return (
    <>
      {suggestions && <TypeSuggestions suggestions={suggestions.types} current={state.type} onPick={suggestions.pick} />}
      <span className="apb-cb-lbl" id="apb-we-types">
        {t('widgetEditor.display.title', { defaultValue: 'Display' })}
      </span>
      <div className="apb-we-types" role="group" aria-labelledby="apb-we-types">
        {shown.map(id => (
          <button
            key={id}
            type="button"
            aria-pressed={state.type === id}
            onClick={() => setState(setType(state, id))}
            title={
              typeInfo(id).widget !== widgetType
                ? t('chartBuilder.chart.changesWidget', { defaultValue: 'Changes the widget to: {{type}}', type: types[id] })
                : types[id]
            }
          >
            {TYPE_ICONS[id]}
            <span>{types[id]}</span>
          </button>
        ))}
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="apb-we-types__more">
          <span>{all ? t('widgetEditor.display.fewer', { defaultValue: 'fewer' }) : t('widgetEditor.display.more', { defaultValue: 'more …' })}</span>
        </button>
      </div>
      {info.widget !== widgetType && (
        <p className="apb-cb-muted">
          {t('chartBuilder.chart.widgetChange', { defaultValue: 'On apply the widget becomes a "{{type}}" widget.', type: types[state.type] })}
        </p>
      )}

      <label className="apb-cb-field">
        {t('widgetEditor.display.tileTitle', { defaultValue: 'Title' })}
        <input type="text" value={state.title || ''} onChange={e => setState({ ...state, title: e.target.value })} />
      </label>

      {state.metrics.length > 0 && (
        <NumberFormatField
          idPrefix="apb-we-num"
          withNumber={false}
          value={choiceOf(firstFormat)}
          onChange={choice => {
            const format = formatTextOf(choice) || undefined;
            // one choice for all measures: legends, axes and tooltips read the same format
            setState({ ...state, metrics: state.metrics.map(m => ({ ...m, format })) });
          }}
        />
      )}

      <ColourOptions widget={info.widget} chartType={chartType} look={look} setLook={setLook} />

      <span className="apb-cb-lbl">{t('widgetEditor.display.interaction', { defaultValue: 'Interaction' })}</span>
      <ClickOptions
        widget={info.widget}
        look={look}
        setLook={setLook}
        clickable={clickable}
        drill
        click={state.interaction.pointClick}
        setClick={v => setState({ ...state, interaction: { ...state.interaction, pointClick: v as PointClick } })}
      />

      <details className="apb-we-details">
        <summary>{t('widgetEditor.display.moreOptions', { defaultValue: 'More options' })}</summary>
        <div className="apb-we-details__body">
          <ChartLookOptions widget={info.widget} chartType={chartType} look={look} setLook={setLook} stacked={state.type === 'barStacked'} />
          {info.widget === 'chart' && <AxesTab state={state} setState={setState} fields={fields} />}
          <CrossFilterSettings state={state} setState={setState} fields={fields} />
          <DrillColumns state={state} setState={setState} fields={fields} />
          {info.widget !== 'chart' && (
            <p className="apb-cb-muted">
              {t('widgetEditor.display.panelHint', { defaultValue: 'Further settings of this tile are in its properties panel.' })}
            </p>
          )}
        </div>
      </details>
    </>
  );
};
