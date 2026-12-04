import React from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import type { DatasetFields } from '../../../chartquery/types';
import type { BuilderAnalysis, BuilderState } from '../state';
import { COMPARISON_OFFSETS, newKey, typeInfo } from '../state';
import { offsetLabel } from '../texts';
import { RENDERER } from '../renderer';

interface Props {
  state: BuilderState;
  setState: (next: BuilderState) => void;
  fields: DatasetFields | null;
}

/**
 * Analysis on the server: comparison with an earlier period, rolling values, share, filling
 * gaps, the usual band of the last weeks - and threshold lines, which are drawn by the chart itself.
 */
export const AnalysisTab: React.FC<Props> = ({ state, setState }) => {
  const { t } = useTranslation();
  const a = state.analysis;
  const set = (patch: Partial<BuilderAnalysis>) => setState({ ...state, analysis: { ...a, ...patch } });
  const timeX = !!state.x?.grain;
  const info = typeInfo(state.type);
  const offsets = a.comparison?.offsets || [];
  const toggleOffset = (o: string, on: boolean) => {
    const next = on ? [...offsets, o].slice(0, 3) : offsets.filter(x => x !== o);
    set({ comparison: next.length ? { offsets: next, output: a.comparison?.output || 'actual' } : undefined });
  };

  if (!info.analysis)
    return (
      <p className="apb-cb-muted">{t('chartBuilder.analysis.notForType', { defaultValue: 'This chart type shows the values as they are - no analysis.' })}</p>
    );

  return (
    <>
      <fieldset className="apb-cb-metric" style={{ margin: 0 }}>
        <legend className="apb-cb-lbl">{t('chartBuilder.analysis.comparison', { defaultValue: 'Compare with' })}</legend>
        <div className="apb-cb-chips">
          {COMPARISON_OFFSETS.map(o => (
            <label key={o} className="apb-cb-check">
              <input
                type="checkbox"
                checked={offsets.includes(o)}
                disabled={!offsets.includes(o) && offsets.length >= 3}
                onChange={e => toggleOffset(o, e.target.checked)}
              />
              {offsetLabel(t, o)}
            </label>
          ))}
        </div>
        {offsets.length > 0 && (
          <label className="apb-cb-field">
            {t('chartBuilder.analysis.output', { defaultValue: 'Show as' })}
            <select value={a.comparison?.output || 'actual'} onChange={e => set({ comparison: { offsets, output: e.target.value as 'actual' } })}>
              <option value="actual">{t('chartBuilder.analysis.outputActual', { defaultValue: 'the earlier value' })}</option>
              <option value="difference">{t('chartBuilder.analysis.outputDifference', { defaultValue: 'difference' })}</option>
              <option value="percent">{t('chartBuilder.analysis.outputPercent', { defaultValue: 'change in %' })}</option>
              <option value="ratio">{t('chartBuilder.analysis.outputRatio', { defaultValue: 'ratio' })}</option>
            </select>
          </label>
        )}
        {offsets.length > 0 && state.groupBy.length > 0 && state.type !== 'table' && (
          <p className="apb-cb-muted">
            {t('chartBuilder.analysis.compareSplit', {
              defaultValue: 'With a split the chart shows the current values; the earlier ones are in the table view.'
            })}
          </p>
        )}
        {offsets.length > 0 && !state.time?.range && !state.time?.bind && (
          <p className="apb-cb-error">{t('chartBuilder.problem.needsTime', { defaultValue: 'A comparison needs a time range (step Data).' })}</p>
        )}
      </fieldset>

      <div className="apb-cb-row">
        <label className="apb-cb-field">
          {t('chartBuilder.analysis.rolling', { defaultValue: 'Rolling' })}
          <select
            value={a.rolling?.type || ''}
            disabled={!timeX}
            onChange={e => set({ rolling: e.target.value ? { type: e.target.value as 'mean', window: a.rolling?.window || 7 } : undefined })}
          >
            <option value="">{t('chartBuilder.off', { defaultValue: 'off' })}</option>
            <option value="mean">{t('chartBuilder.analysis.rollingMean', { defaultValue: 'mean' })}</option>
            <option value="sum">{t('chartBuilder.analysis.rollingSum', { defaultValue: 'sum' })}</option>
            <option value="std">{t('chartBuilder.analysis.rollingStd', { defaultValue: 'standard deviation' })}</option>
            <option value="cumsum">{t('chartBuilder.analysis.rollingCumsum', { defaultValue: 'cumulative' })}</option>
          </select>
        </label>
        {a.rolling && a.rolling.type !== 'cumsum' && (
          <label className="apb-cb-field">
            {t('chartBuilder.analysis.window', { defaultValue: 'over points' })}
            <input
              type="number"
              min={2}
              max={366}
              value={a.rolling.window || 7}
              onChange={e => set({ rolling: { ...a.rolling!, window: Number(e.target.value) || 7 } })}
            />
          </label>
        )}
      </div>

      <div className="apb-cb-row">
        <label className="apb-cb-field">
          {t('chartBuilder.analysis.fill', { defaultValue: 'Gaps' })}
          <select value={a.fill || ''} disabled={!timeX} onChange={e => set({ fill: (e.target.value || undefined) as BuilderAnalysis['fill'] })}>
            <option value="">{t('chartBuilder.analysis.fillOff', { defaultValue: 'leave' })}</option>
            <option value="zero">{t('chartBuilder.analysis.fillZero', { defaultValue: 'fill with 0' })}</option>
            <option value="null">{t('chartBuilder.analysis.fillNull', { defaultValue: 'empty points' })}</option>
            <option value="previous">{t('chartBuilder.analysis.fillPrevious', { defaultValue: 'previous value' })}</option>
          </select>
        </label>
        <label className="apb-cb-field">
          {t('chartBuilder.analysis.contribution', { defaultValue: 'Share' })}
          <select
            value={a.contribution?.orientation || ''}
            onChange={e => set({ contribution: e.target.value ? { orientation: e.target.value as 'row' } : undefined })}
          >
            <option value="">{t('chartBuilder.off', { defaultValue: 'off' })}</option>
            <option value="row">{t('chartBuilder.analysis.shareRow', { defaultValue: 'of the total per point' })}</option>
            <option value="column">{t('chartBuilder.analysis.shareColumn', { defaultValue: 'of the series total' })}</option>
          </select>
        </label>
      </div>

      <div className="apb-cb-row">
        <label className="apb-cb-field">
          {t('chartBuilder.analysis.band', { defaultValue: 'Usual band' })}
          <select
            value={a.band ? String(a.band.weeks) : ''}
            disabled={!timeX}
            onChange={e => set({ band: e.target.value ? { weeks: Number(e.target.value), stat: a.band?.stat || 'minmax' } : undefined })}
          >
            <option value="">{t('chartBuilder.off', { defaultValue: 'off' })}</option>
            {[2, 4, 8, 12].map(w => (
              <option key={w} value={w}>
                {t('chartBuilder.analysis.bandWeeks', { defaultValue: 'last {{n}} weeks', n: w })}
              </option>
            ))}
          </select>
        </label>
        {a.band && (
          <label className="apb-cb-field">
            {t('chartBuilder.analysis.bandStat', { defaultValue: 'from' })}
            <select value={a.band.stat} onChange={e => set({ band: { ...a.band!, stat: e.target.value as 'minmax' } })}>
              <option value="minmax">{t('chartBuilder.analysis.bandMinMax', { defaultValue: 'min to max' })}</option>
              <option value="quantiles">{t('chartBuilder.analysis.bandQuantiles', { defaultValue: '10 % to 90 %' })}</option>
            </select>
          </label>
        )}
      </div>
      {!timeX && (
        <p className="apb-cb-muted">{t('chartBuilder.analysis.needsTimeX', { defaultValue: 'Rolling, gaps and the usual band need a time x axis.' })}</p>
      )}
      {a.band && !RENDERER.band && (
        <p className="apb-cb-muted">
          {t('chartBuilder.analysis.bandNotDrawn', { defaultValue: 'The band columns are in the answer; the chart draws them once it supports bands.' })}
        </p>
      )}

      <p className="apb-cb-lbl">{t('chartBuilder.analysis.thresholds', { defaultValue: 'Threshold lines' })}</p>
      {!RENDERER.thresholds && (
        <p className="apb-cb-muted">
          {t('chartBuilder.analysis.thresholdsNotDrawn', { defaultValue: 'Threshold lines come with the next chart renderer update.' })}
        </p>
      )}
      {RENDERER.thresholds && (
        <>
          {state.thresholds.map(th => (
            <div key={th.key} className="apb-cb-row">
              <input
                type="number"
                aria-label={t('chartBuilder.analysis.thresholdValue', { defaultValue: 'Value' })}
                value={th.value}
                onChange={e => setState({ ...state, thresholds: state.thresholds.map(x => (x.key === th.key ? { ...x, value: e.target.value } : x)) })}
              />
              <input
                type="text"
                aria-label={t('chartBuilder.analysis.thresholdLabel', { defaultValue: 'Label' })}
                placeholder={t('chartBuilder.analysis.thresholdLabel', { defaultValue: 'Label' })}
                value={th.label || ''}
                onChange={e => setState({ ...state, thresholds: state.thresholds.map(x => (x.key === th.key ? { ...x, label: e.target.value } : x)) })}
              />
              <select
                aria-label={t('chartBuilder.analysis.thresholdTone', { defaultValue: 'Tone' })}
                value={th.tone || 'critical'}
                onChange={e =>
                  setState({ ...state, thresholds: state.thresholds.map(x => (x.key === th.key ? { ...x, tone: e.target.value as 'critical' } : x)) })
                }
              >
                <option value="critical">{t('chartBuilder.analysis.toneCritical', { defaultValue: 'critical' })}</option>
                <option value="warning">{t('chartBuilder.analysis.toneWarning', { defaultValue: 'warning' })}</option>
                <option value="good">{t('chartBuilder.analysis.toneGood', { defaultValue: 'good' })}</option>
                <option value="neutral">{t('chartBuilder.analysis.toneNeutral', { defaultValue: 'neutral' })}</option>
              </select>
              <button
                type="button"
                className="apb-cb-iconbtn apb-cb-fixed"
                onClick={() => setState({ ...state, thresholds: state.thresholds.filter(x => x.key !== th.key) })}
                aria-label={t('chartBuilder.remove', { defaultValue: 'Remove' })}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="apb-cb-btn apb-cb-btn--small apb-cb-btn--ghost"
            style={{ alignSelf: 'flex-start' }}
            disabled={state.thresholds.length >= 5}
            onClick={() => setState({ ...state, thresholds: [...state.thresholds, { key: newKey('t'), value: '' }] })}
          >
            <Plus size={13} /> {t('chartBuilder.analysis.addThreshold', { defaultValue: 'Threshold' })}
          </button>
        </>
      )}
    </>
  );
};
