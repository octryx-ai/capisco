import React from 'react';
import { useTranslation } from 'react-i18next';
import { FieldItem, JsonListEditor, KeyValueEditor, PropField } from '../../components/props';
import { usePageQueryNames } from '../../hooks/usePageData';
import { usePagePresentation } from '../../utils/usePagePresentation';

/**
 * Properties of the Superset-parity rendering options that are lists or maps: band, reference lines and
 * areas, event markers (section "Marks") and the per-series formats and styles (section "Formats"). Kept
 * apart from ChartProperties so that file stays the overview of the simple fields.
 */

const FORMAT_SUGGESTIONS = [
  'integer',
  'decimal:2',
  'percent',
  'percent:1',
  'percent_raw',
  'compact',
  'delta',
  'currency:USD',
  'currency:EUR',
  'duration:ms',
  'duration:s',
  'date',
  'datetime',
  'time',
  'month'
];

/** Format texts plus the shared format profiles of the page theme (profile:<id>). */
export const useFormatSuggestions = (): string[] => {
  const profiles = usePagePresentation().formatProfiles || {};
  return [...FORMAT_SUGGESTIONS, ...Object.keys(profiles).map(id => `profile:${id}`)];
};

/** A text field with format suggestions (datalist). */
export const FormatField: React.FC<{ label: string; value: string; onChange: (v: string) => void; hint?: string }> = ({ label, value, onChange, hint }) => {
  const id = React.useId();
  const suggestions = useFormatSuggestions();
  return (
    <>
      <PropField label={label} hint={hint}>
        <input type="text" value={value} list={`${id}-formats`} spellCheck={false} placeholder="decimal:2" onChange={e => onChange(e.target.value)} />
      </PropField>
      <datalist id={`${id}-formats`}>
        {suggestions.map(s => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </>
  );
};

export const useMarkItems = (set: (key: string, value: unknown) => void): FieldItem[] => {
  const { t } = useTranslation();
  const queryNames = usePageQueryNames();
  const tones = [
    { value: 'neutral', label: t('props.chart.toneNeutral', { defaultValue: 'Neutral' }) },
    { value: 'critical', label: t('props.chart.toneCritical', { defaultValue: 'Critical' }) },
    { value: 'warning', label: t('props.chart.toneWarning', { defaultValue: 'Warning' }) },
    { value: 'good', label: t('props.chart.toneGood', { defaultValue: 'Good' }) }
  ];
  const hasEvents = (v: Record<string, any>) => !!v.eventsQuery;
  return [
    {
      kind: 'custom',
      render: v => {
        const mode = v.bands === 'auto' ? 'auto' : v.bands ? 'list' : '';
        return (
          <>
            <PropField
              label={t('props.chart.band', { defaultValue: 'Band between two edges' })}
              hint={t('props.chart.bandHint', {
                defaultValue:
                  'A wash between a low and a high column, e.g. the usual range of the last weeks. "From the chart query" uses <metric>__band_lo / __band_hi (analysis.band).'
              })}
            >
              <select value={mode} onChange={e => set('bands', e.target.value === 'auto' ? 'auto' : e.target.value === 'list' ? '[]' : '')}>
                <option value="">{t('props.chart.bandNone', { defaultValue: 'No band' })}</option>
                <option value="auto">{t('props.chart.bandAuto', { defaultValue: 'From the chart query (auto)' })}</option>
                <option value="list">{t('props.chart.bandList', { defaultValue: 'Columns chosen here' })}</option>
              </select>
            </PropField>
            {mode === 'list' && (
              <JsonListEditor
                label={t('props.chart.bands', { defaultValue: 'Bands' })}
                value={v.bands}
                onChange={json => set('bands', json)}
                maxRows={8}
                columns={[
                  { key: 'low', label: t('props.chart.bandLow', { defaultValue: 'Low column' }), type: 'field' },
                  { key: 'high', label: t('props.chart.bandHigh', { defaultValue: 'High column' }), type: 'field' },
                  { key: 'series', label: t('props.chart.bandSeries', { defaultValue: 'Belongs to series (colour)' }), type: 'field', omitEmpty: true },
                  { key: 'label', label: t('props.chart.markLabel', { defaultValue: 'Label' }), omitEmpty: true }
                ]}
                newRow={() => ({ low: '', high: '' })}
              />
            )}
          </>
        );
      }
    },
    {
      kind: 'custom',
      render: v => (
        <JsonListEditor
          label={t('props.chart.referenceLines', { defaultValue: 'Thresholds and reference lines' })}
          value={v.referenceLines || ''}
          onChange={json => set('referenceLines', json === '[]' ? '' : json)}
          maxRows={12}
          hint={t('props.chart.referenceLinesHint', {
            defaultValue:
              'A fixed value, or a column (the limit then follows it as a dashed step line). Axis x: a vertical line at an x value. Each tone has its own dash pattern.'
          })}
          columns={[
            {
              key: 'axis',
              label: t('props.chart.markAxis', { defaultValue: 'Axis' }),
              type: 'select',
              options: [
                { value: 'y', label: t('props.chart.axisY', { defaultValue: 'Y (left)' }) },
                { value: 'y2', label: t('props.chart.axisY2', { defaultValue: 'Y2 (right)' }) },
                { value: 'x', label: t('props.chart.axisX', { defaultValue: 'X' }) }
              ]
            },
            { key: 'value', label: t('props.chart.markValue', { defaultValue: 'Value' }), omitEmpty: true },
            { key: 'field', label: t('props.chart.markField', { defaultValue: 'Or column' }), type: 'field', omitEmpty: true, hidden: row => row.axis === 'x' },
            { key: 'label', label: t('props.chart.markLabel', { defaultValue: 'Label' }), omitEmpty: true },
            { key: 'tone', label: t('props.chart.markTone', { defaultValue: 'Tone' }), type: 'select', options: tones }
          ]}
          newRow={() => ({ axis: 'y', value: '', tone: 'critical' })}
        />
      )
    },
    {
      kind: 'custom',
      render: v => (
        <JsonListEditor
          label={t('props.chart.referenceAreas', { defaultValue: 'Reference areas' })}
          value={v.referenceAreas || ''}
          onChange={json => set('referenceAreas', json === '[]' ? '' : json)}
          maxRows={12}
          hint={t('props.chart.referenceAreasHint', { defaultValue: 'A range from - to: on x a time window (x values), on y a value zone.' })}
          columns={[
            {
              key: 'axis',
              label: t('props.chart.markAxis', { defaultValue: 'Axis' }),
              type: 'select',
              options: [
                { value: 'y', label: t('props.chart.axisY', { defaultValue: 'Y (left)' }) },
                { value: 'y2', label: t('props.chart.axisY2', { defaultValue: 'Y2 (right)' }) },
                { value: 'x', label: t('props.chart.axisX', { defaultValue: 'X' }) }
              ]
            },
            { key: 'from', label: t('props.chart.markFrom', { defaultValue: 'From' }), omitEmpty: true },
            { key: 'to', label: t('props.chart.markTo', { defaultValue: 'To' }), omitEmpty: true },
            { key: 'label', label: t('props.chart.markLabel', { defaultValue: 'Label' }), omitEmpty: true },
            { key: 'tone', label: t('props.chart.markTone', { defaultValue: 'Tone' }), type: 'select', options: tones }
          ]}
          newRow={() => ({ axis: 'x', from: '', to: '', tone: 'neutral' })}
        />
      )
    },
    {
      kind: 'group',
      title: t('props.chart.events', { defaultValue: 'Event markers' }),
      items: [
        {
          kind: 'custom',
          render: v => (
            <PropField
              label={t('props.chart.eventsQuery', { defaultValue: 'Events from a page query' })}
              hint={t('props.chart.eventsQueryHint', {
                defaultValue: 'A second query with one row per event (time, label, optional end and tone). Markers snap to the bucket of the time axis.'
              })}
            >
              <select value={v.eventsQuery || ''} onChange={e => set('eventsQuery', e.target.value)}>
                <option value="">{t('props.chart.eventsNone', { defaultValue: '-- none --' })}</option>
                {queryNames.map(n => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
                {v.eventsQuery && !queryNames.includes(v.eventsQuery) && <option value={v.eventsQuery}>{v.eventsQuery}</option>}
              </select>
            </PropField>
          )
        },
        {
          kind: 'row',
          when: hasEvents,
          items: [
            { key: 'eventsTimeField', label: t('props.chart.eventsTimeField', { defaultValue: 'Time column' }), placeholder: 'time' },
            { key: 'eventsLabelField', label: t('props.chart.eventsLabelField', { defaultValue: 'Label column' }), placeholder: 'label' }
          ]
        },
        {
          kind: 'row',
          when: hasEvents,
          items: [
            { key: 'eventsEndField', label: t('props.chart.eventsEndField', { defaultValue: 'End column (window)' }) },
            { key: 'eventsToneField', label: t('props.chart.eventsToneField', { defaultValue: 'Tone column' }) }
          ]
        },
        {
          key: 'eventColumn',
          label: t('props.chart.eventColumn', { defaultValue: 'Or: event column of the chart rows' }),
          hint: t('props.chart.eventColumnHint', { defaultValue: 'A non-empty value in this column marks its x as an event.' })
        }
      ]
    }
  ];
};

export const useFormatItems = (set: (key: string, value: unknown) => void): FieldItem[] => {
  const { t } = useTranslation();
  return [
    {
      kind: 'custom',
      render: v => (
        <FormatField
          label={t('props.chart.yFormat', { defaultValue: 'Format of the Y axis and its series' })}
          value={v.yFormat || ''}
          onChange={x => set('yFormat', x)}
          hint={t('props.chart.formatHint', {
            defaultValue: 'integer, decimal:2, percent, currency:EUR, compact, duration:ms, date … or profile:<id> (shared format). Empty = as before.'
          })}
        />
      )
    },
    {
      kind: 'custom',
      when: v => !!v.y2Fields,
      render: v => (
        <FormatField
          label={t('props.chart.y2Format', { defaultValue: 'Format of the right axis' })}
          value={v.y2Format || ''}
          onChange={x => set('y2Format', x)}
        />
      )
    },
    {
      kind: 'custom',
      render: v => (
        <FormatField label={t('props.chart.xFormat', { defaultValue: 'Format of the X values' })} value={v.xFormat || ''} onChange={x => set('xFormat', x)} />
      )
    },
    {
      kind: 'custom',
      render: v => (
        <KeyValueEditor
          label={t('props.chart.seriesFormats', { defaultValue: 'Format per series' })}
          value={v.seriesFormats || ''}
          onChange={json => set('seriesFormats', json === '{}' ? '' : json)}
          keyLabel={t('props.chart.seriesKey', { defaultValue: 'Series' })}
          valueLabel={t('props.chart.format', { defaultValue: 'Format' })}
          valueSuggestions={FORMAT_SUGGESTIONS}
        />
      )
    },
    {
      kind: 'custom',
      render: v => (
        <KeyValueEditor
          label={t('props.chart.seriesStyles', { defaultValue: 'Mark per series' })}
          value={v.seriesStyles || ''}
          onChange={json => set('seriesStyles', json === '{}' ? '' : json)}
          hint={t('props.chart.seriesStylesHint', {
            defaultValue: 'Mix marks (bars + line), a step line, or a dashed comparison series (e.g. previous week).'
          })}
          keyLabel={t('props.chart.seriesKey', { defaultValue: 'Series' })}
          valueColumns={[
            {
              key: 'mark',
              label: t('props.chart.mark', { defaultValue: 'Mark' }),
              type: 'select',
              omitEmpty: true,
              options: [
                { value: '', label: t('props.chart.markDefault', { defaultValue: 'As the chart type' }) },
                { value: 'bar', label: t('props.chart.typeBar', { defaultValue: 'Bar' }) },
                { value: 'line', label: t('props.chart.typeLine', { defaultValue: 'Line' }) },
                { value: 'step', label: t('props.chart.markStep', { defaultValue: 'Step line' }) },
                { value: 'area', label: t('props.chart.typeArea', { defaultValue: 'Area' }) }
              ]
            },
            { key: 'dash', label: t('props.chart.dash', { defaultValue: 'Dashed' }), type: 'checkbox', omitEmpty: true }
          ]}
        />
      )
    }
  ];
};
