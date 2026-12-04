import React from 'react';
import { useTranslation } from 'react-i18next';
import type { DatasetFields } from '../../../chartquery/types';
import type { BuilderState } from '../state';
import { typeInfo } from '../state';
import { RENDERER } from '../renderer';
import { fieldLabel } from './controls';

interface Props {
  state: BuilderState;
  setState: (next: BuilderState) => void;
  fields: DatasetFields | null;
}

/** Axis titles, the right axis for a second scale, and the renderer's axis options where it has them. */
export const AxesTab: React.FC<Props> = ({ state, setState, fields }) => {
  const { t } = useTranslation();
  const look = state.look;
  const setLook = (key: string, value: string) => setState({ ...state, look: { ...look, [key]: value } });
  const chart = typeInfo(state.type).widget === 'chart' && state.type !== 'pie';
  if (!chart) return <p className="apb-cb-muted">{t('chartBuilder.axes.notForType', { defaultValue: 'This chart type has no axes to set.' })}</p>;
  const split = state.groupBy.length > 0;
  return (
    <>
      <div className="apb-cb-row">
        <label className="apb-cb-field">
          {t('chartBuilder.axes.xTitle', { defaultValue: 'Title of the x axis' })}
          <input
            type="text"
            value={look.xAxisLabel || ''}
            placeholder={state.x ? fieldLabel(fields, state.x.column) : ''}
            onChange={e => setLook('xAxisLabel', e.target.value)}
          />
        </label>
        <label className="apb-cb-field">
          {t('chartBuilder.axes.yTitle', { defaultValue: 'Title of the y axis' })}
          <input type="text" value={look.yAxisLabel || ''} onChange={e => setLook('yAxisLabel', e.target.value)} />
        </label>
      </div>
      {!split && state.metrics.length > 1 && (
        <>
          <p className="apb-cb-lbl">{t('chartBuilder.axes.right', { defaultValue: 'Right axis' })}</p>
          {state.metrics.map(m => (
            <label key={m.key} className="apb-cb-check">
              <input
                type="checkbox"
                checked={state.rightAxis.includes(m.key)}
                onChange={e => setState({ ...state, rightAxis: e.target.checked ? [...state.rightAxis, m.key] : state.rightAxis.filter(k => k !== m.key) })}
              />
              {m.label || (m.metric ? fields?.metrics.find(x => x.name === m.metric)?.label || m.metric : fieldLabel(fields, m.column || ''))}
            </label>
          ))}
          {state.rightAxis.length > 0 && (
            <label className="apb-cb-field">
              {t('chartBuilder.axes.y2Title', { defaultValue: 'Title of the right axis' })}
              <input type="text" value={look.y2AxisLabel || ''} onChange={e => setLook('y2AxisLabel', e.target.value)} />
            </label>
          )}
        </>
      )}
      {RENDERER.yScale && (
        <>
          <div className="apb-cb-row">
            <label className="apb-cb-field">
              {t('chartBuilder.axes.scale', { defaultValue: 'Scale' })}
              <select value={look.yScale || ''} onChange={e => setLook('yScale', e.target.value)}>
                <option value="">{t('chartBuilder.axes.linear', { defaultValue: 'linear' })}</option>
                <option value="log">{t('chartBuilder.axes.log', { defaultValue: 'logarithmic' })}</option>
              </select>
            </label>
            <label className="apb-cb-field">
              {t('chartBuilder.axes.min', { defaultValue: 'Minimum' })}
              <input
                type="number"
                value={look.yMin || ''}
                placeholder={t('chartBuilder.auto', { defaultValue: 'auto' })}
                onChange={e => setLook('yMin', e.target.value)}
              />
            </label>
            <label className="apb-cb-field">
              {t('chartBuilder.axes.max', { defaultValue: 'Maximum' })}
              <input
                type="number"
                value={look.yMax || ''}
                placeholder={t('chartBuilder.auto', { defaultValue: 'auto' })}
                onChange={e => setLook('yMax', e.target.value)}
              />
            </label>
          </div>
        </>
      )}
      {RENDERER.orientation && state.type !== 'line' && state.type !== 'area' && (
        <label className="apb-cb-check">
          <input type="checkbox" checked={look.orientation === 'horizontal'} onChange={e => setLook('orientation', e.target.checked ? 'horizontal' : '')} />
          {t('chartBuilder.axes.horizontal', { defaultValue: 'Horizontal bars' })}
        </label>
      )}
    </>
  );
};
