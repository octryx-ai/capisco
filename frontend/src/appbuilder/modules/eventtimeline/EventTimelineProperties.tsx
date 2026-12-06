import React from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarRange, Flag, LayoutTemplate, MessageSquare, MousePointerClick, Palette, SlidersHorizontal } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import {
  DataSourceSection,
  JsonListEditor,
  KeyValueEditor,
  PageLinkEditor,
  PropField,
  PropRow,
  PropSection,
  PropTitleSlot,
  SegmentedControl,
  ToggleField
} from '../../components/props';
import { parseJsonList } from '../../components/props/list/jsonList';
import { parseKeyValue } from '../../components/props/keyvalue/keyValue';
import { pageLinkSummary } from '../../components/props/keyvalue/PageLinkEditor';
import { TimelineStyleName, timelineStyleName } from './styleModel';
import { TimelineStylePicker } from './TimelineStylePicker';
import { browserTimeZone } from '../../../utils/timeZones';

const STATUS_TOKENS = ['good', 'warning', 'serious', 'critical'];

/** Event timeline: data, fields and label format, colours, markers, time range and zoom, tooltip, click. */
export const EventTimelineProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const set = (key: string, value: string) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const on = (key: string, fallback: boolean) => (p[key] === undefined || p[key] === '' ? fallback : String(p[key]) === 'true');
  const format = p.labelFormat || 'text';
  const colours = parseKeyValue(p.colors);
  const markers = parseJsonList(p.markers || '');
  const tips = parseJsonList(p.tooltipFields || '');
  const action = ['select', 'param', 'link', 'none'].includes(p.clickAction) ? p.clickAction : 'select';
  const style = timelineStyleName(p.timelineStyle);
  const styles: Array<{ value: TimelineStyleName; label: string; hint: string }> = [
    {
      value: 'lanes',
      label: t('props.eventtimeline.styleLanes', { defaultValue: 'Lanes' }),
      hint: t('props.eventtimeline.styleLanesHint', { defaultValue: 'A lane per status, markers sized by amount, volume strip' })
    },
    {
      value: 'track',
      label: t('props.eventtimeline.styleTrack', { defaultValue: 'Track' }),
      hint: t('props.eventtimeline.styleTrackHint', { defaultValue: 'One track with line icons, pills above and below, overview' })
    },
    {
      value: 'card',
      label: t('props.eventtimeline.styleCard', { defaultValue: 'Cards' }),
      hint: t('props.eventtimeline.styleCardHint', { defaultValue: 'Event cards on the axis, for the few events of one record' })
    },
    {
      value: 'classic',
      label: t('props.eventtimeline.styleClassic', { defaultValue: 'Classic' }),
      hint: t('props.eventtimeline.styleClassicHint', { defaultValue: 'Pins with boxed labels, as before' })
    }
  ];
  const formatOptions = [
    { value: 'text', label: t('props.eventtimeline.formatText', { defaultValue: 'Text as it is' }) },
    { value: 'currency', label: t('props.eventtimeline.formatCurrency', { defaultValue: 'Amount with currency' }) },
    { value: 'number', label: t('props.eventtimeline.formatNumber', { defaultValue: 'Number' }) },
    { value: 'compact', label: t('props.eventtimeline.formatCompact', { defaultValue: 'Compact number (12K)' }) },
    { value: 'datetime', label: t('props.eventtimeline.formatDatetime', { defaultValue: 'Date and time' }) }
  ];

  return (
    <>
      <DataSourceSection
        id="eventtimeline.data"
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        rowLimit
        selectionSource
        labels={{
          sqlHint: t('props.eventtimeline.queryHint', {
            defaultValue:
              'One event per row: a time, optionally a label value (e.g. amount) and a category (e.g. status). ${param.from} / ${param.to} take the own date range.'
          })
        }}
      />

      <PropSection
        id="eventtimeline.style"
        icon={<LayoutTemplate />}
        title={t('props.eventtimeline.sectionStyle', { defaultValue: 'Style' })}
        summary={styles.find(st => st.value === style)?.label || ''}
      >
        <TimelineStylePicker
          value={style}
          options={styles}
          label={t('props.eventtimeline.timelineStyle', { defaultValue: 'Timeline style' })}
          onChange={v => set('timelineStyle', v)}
        />
        <div style={{ fontSize: 11, lineHeight: 1.4, color: 'var(--apb-muted, #656c7a)', margin: '8px 0' }}>
          {t('props.eventtimeline.styleNote', {
            defaultValue:
              'A style changes the drawing only: range, zoom, legend, markers, tooltip and click work the same in each. Lanes, track and cards show the status as colour and shape (disc with ! for failed, triangle for delayed, tick for completed) and dim the rest when an event is selected.'
          })}
        </div>
        {style === 'lanes' && (
          <>
            <PropRow>
              <PropField
                label={t('props.eventtimeline.laneField', { defaultValue: 'Lane by field' })}
                hint={t('props.eventtimeline.laneFieldHint', { defaultValue: 'Empty = the colour field.' })}
              >
                <input type="text" value={p.laneField || ''} placeholder={p.colorField || 'status'} onChange={e => set('laneField', e.target.value)} />
              </PropField>
              <PropField
                label={t('props.eventtimeline.laneOrder', { defaultValue: 'Lane order' })}
                hint={t('props.eventtimeline.laneOrderHint', { defaultValue: 'Values separated by commas; the rest by status.' })}
              >
                <input type="text" value={p.laneOrder || ''} placeholder="Completed, Pending, Blocked" onChange={e => set('laneOrder', e.target.value)} />
              </PropField>
            </PropRow>
            <PropRow>
              <PropField
                label={t('props.eventtimeline.sizeField', { defaultValue: 'Marker size by field' })}
                hint={t('props.eventtimeline.sizeFieldHint', { defaultValue: 'A number, e.g. the amount. Empty = the label field.' })}
              >
                <input type="text" value={p.sizeField || ''} placeholder={p.labelField || 'amount'} onChange={e => set('sizeField', e.target.value)} />
              </PropField>
              <PropField
                label={t('props.eventtimeline.topLabels', { defaultValue: 'Value pills per lane' })}
                hint={t('props.eventtimeline.topLabelsHint', { defaultValue: 'The biggest values; hovered and selected events always.' })}
              >
                <input type="number" min={0} max={50} value={p.topLabels ?? ''} placeholder="3" onChange={e => set('topLabels', e.target.value)} />
              </PropField>
            </PropRow>
          </>
        )}
        {(style === 'track' || style === 'card') && (
          <>
            <PropRow>
              <PropField
                label={t('props.eventtimeline.iconField', { defaultValue: 'Icon by field' })}
                hint={t('props.eventtimeline.iconFieldHint', { defaultValue: 'Icon key per row (e.g. travel) or a value mapped below.' })}
              >
                <input type="text" value={p.iconField || ''} placeholder="channel_icon" onChange={e => set('iconField', e.target.value)} />
              </PropField>
              <PropField label={t('props.eventtimeline.defaultIcon', { defaultValue: 'Default icon' })}>
                <input type="text" value={p.defaultIcon || ''} placeholder="card" onChange={e => set('defaultIcon', e.target.value)} />
              </PropField>
            </PropRow>
            <KeyValueEditor
              label={t('props.eventtimeline.iconMap', { defaultValue: 'Value → icon' })}
              value={p.iconMap || ''}
              onChange={json => set('iconMap', json)}
              keyLabel={t('props.panel.colValue', { defaultValue: 'Value' })}
              keyPlaceholder="5995"
              valueLabel={t('props.eventtimeline.colIcon', { defaultValue: 'Icon key' })}
              valuePlaceholder="computer"
            />
            {
              <PropRow>
                <PropField label={t('props.eventtimeline.subtitleField', { defaultValue: 'Second line (field)' })}>
                  <input type="text" value={p.subtitleField || ''} placeholder="shop_name" onChange={e => set('subtitleField', e.target.value)} />
                </PropField>
                <PropField label={t('props.eventtimeline.countryField', { defaultValue: 'Country (field)' })}>
                  <input type="text" value={p.countryField || ''} placeholder="shop_country" onChange={e => set('countryField', e.target.value)} />
                </PropField>
              </PropRow>
            }
            <ToggleField
              label={t('props.eventtimeline.minimap', { defaultValue: 'Overview strip to choose the range' })}
              checked={on('minimap', style === 'track')}
              onChange={c => set('minimap', c ? 'true' : 'false')}
            />
          </>
        )}
      </PropSection>

      <PropSection
        id="eventtimeline.fields"
        defaultOpen
        icon={<SlidersHorizontal />}
        title={t('props.panel.fieldsSection', { defaultValue: 'Fields & display' })}
        summary={[p.timeField, p.labelField, formatOptions.find(o => o.value === format)?.label].filter(Boolean).join(' · ')}
      >
        <PropTitleSlot />
        <PropRow>
          <PropField label={t('props.eventtimeline.timeField', { defaultValue: 'Time field' })}>
            <input type="text" value={p.timeField || ''} placeholder="event_time" onChange={e => set('timeField', e.target.value)} />
          </PropField>
          <PropField label={t('props.eventtimeline.labelField', { defaultValue: 'Label field (on the pin)' })}>
            <input type="text" value={p.labelField || ''} placeholder="amount" onChange={e => set('labelField', e.target.value)} />
          </PropField>
        </PropRow>
        <PropField label={t('props.eventtimeline.labelFormat', { defaultValue: 'Label format' })}>
          <select value={format} onChange={e => set('labelFormat', e.target.value)}>
            {formatOptions.map(o => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </PropField>
        {format === 'currency' && (
          <PropRow>
            <PropField label={t('props.eventtimeline.currencyField', { defaultValue: 'Currency field' })}>
              <input type="text" value={p.currencyField || ''} placeholder="currency" onChange={e => set('currencyField', e.target.value)} />
            </PropField>
            <PropField label={t('props.eventtimeline.currency', { defaultValue: 'or fixed currency' })}>
              <input type="text" value={p.currency || ''} placeholder="EUR" maxLength={3} onChange={e => set('currency', e.target.value.toUpperCase())} />
            </PropField>
          </PropRow>
        )}
        {['currency', 'number', 'compact'].includes(format) && (
          <PropField label={t('props.eventtimeline.decimals', { defaultValue: 'Decimals (empty = automatic)' })}>
            <input type="number" min={0} max={6} value={p.decimals ?? ''} onChange={e => set('decimals', e.target.value)} />
          </PropField>
        )}
        <PropRow>
          <PropField label={t('props.eventtimeline.idField', { defaultValue: 'Id field (optional)' })}>
            <input type="text" value={p.idField || ''} placeholder="order_id" onChange={e => set('idField', e.target.value)} />
          </PropField>
          <PropField
            label={t('props.eventtimeline.maxLabelRows', { defaultValue: 'Label rows' })}
            hint={t('props.eventtimeline.maxLabelRowsHint', { defaultValue: 'Labels stack in up to this many rows; beyond that close events are bundled.' })}
          >
            <input type="number" min={1} max={20} value={p.maxLabelRows || ''} placeholder="6" onChange={e => set('maxLabelRows', e.target.value)} />
          </PropField>
        </PropRow>
        <PropField label={t('props.eventtimeline.toneChips', { defaultValue: 'Category chips' })}>
          <select value={p.toneChips || 'counts'} onChange={e => set('toneChips', e.target.value === 'counts' ? '' : e.target.value)}>
            <option value="counts">{t('props.eventtimeline.toneChipsCounts', { defaultValue: 'With counts' })}</option>
            <option value="plain">{t('props.eventtimeline.toneChipsPlain', { defaultValue: 'Without counts' })}</option>
            <option value="off">{t('props.eventtimeline.toneChipsOff', { defaultValue: 'Hidden' })}</option>
          </select>
        </PropField>
        <PropField label={t('props.eventtimeline.emptyText', { defaultValue: 'Text without events' })}>
          <input
            type="text"
            value={p.emptyText || ''}
            placeholder={t('widget.eventtimeline.noEvents', { defaultValue: 'No events' })}
            onChange={e => set('emptyText', e.target.value)}
          />
        </PropField>
      </PropSection>

      <PropSection
        id="eventtimeline.colours"
        icon={<Palette />}
        title={t('props.eventtimeline.sectionColours', { defaultValue: 'Colours & legend' })}
        summary={
          [p.colorField, colours.entries.length ? colours.entries.map(e => e.key).join(', ') : '', p.colorListId ? `#${p.colorListId}` : '']
            .filter(Boolean)
            .join(' · ') || t('props.statetimeline.summaryPalette', { defaultValue: 'Palette' })
        }
      >
        <PropField label={t('props.eventtimeline.colorField', { defaultValue: 'Colour by field' })}>
          <input type="text" value={p.colorField || ''} placeholder="status" onChange={e => set('colorField', e.target.value)} />
        </PropField>
        <KeyValueEditor
          label={t('props.eventtimeline.colors', { defaultValue: 'Value → colour' })}
          hint={t('props.eventtimeline.colorsHint', {
            defaultValue: 'good, warning, serious, critical or a CSS colour. Values without an entry take the mapping list, then the palette.'
          })}
          value={p.colors || ''}
          onChange={json => set('colors', json)}
          keyLabel={t('props.panel.colValue', { defaultValue: 'Value' })}
          keyPlaceholder="Blocked"
          valueLabel={t('props.panel.colColour', { defaultValue: 'Colour' })}
          valuePlaceholder="critical"
          valueSuggestions={STATUS_TOKENS}
        />
        <PropField label={t('props.eventtimeline.colorList', { defaultValue: 'Mapping list for legend texts and colours (id, optional)' })}>
          <input type="number" min={1} value={p.colorListId || ''} onChange={e => set('colorListId', e.target.value)} />
        </PropField>
      </PropSection>

      <PropSection
        id="eventtimeline.markers"
        icon={<Flag />}
        title={t('props.eventtimeline.sectionMarkers', { defaultValue: 'Markers' })}
        summary={
          markers.rows
            .map(r => r.label || r.field || r.param || r.source)
            .filter(Boolean)
            .join(', ') || t('props.panel.none', { defaultValue: 'None' })
        }
      >
        <JsonListEditor
          label={t('props.eventtimeline.markersList', { defaultValue: 'Vertical lines' })}
          value={p.markers || ''}
          onChange={json => set('markers', json)}
          maxRows={20}
          hint={t('props.eventtimeline.markersHint', {
            defaultValue: "A moment from a field (of a page query's first row, or of the first event that has it), a page parameter, a fixed value or now."
          })}
          newRow={() => ({ label: '', source: 'field', field: '' })}
          columns={[
            { key: 'label', label: t('props.panel.colLabel', { defaultValue: 'Label' }), placeholder: 't:…' },
            {
              key: 'source',
              label: t('props.eventtimeline.markerSource', { defaultValue: 'From' }),
              type: 'select',
              options: [
                { value: 'field', label: t('props.eventtimeline.sourceField', { defaultValue: 'Field' }) },
                { value: 'param', label: t('props.eventtimeline.sourceParam', { defaultValue: 'Page parameter' }) },
                { value: 'value', label: t('props.eventtimeline.sourceValue', { defaultValue: 'Fixed value' }) },
                { value: 'now', label: t('props.eventtimeline.sourceNow', { defaultValue: 'Now' }) }
              ]
            },
            {
              key: 'field',
              label: t('props.eventtimeline.markerField', { defaultValue: 'Field' }),
              placeholder: 'due_time',
              omitEmpty: true,
              hidden: row => (row.source || 'field') !== 'field'
            },
            {
              key: 'query',
              label: t('props.eventtimeline.markerQuery', { defaultValue: 'Page query (optional)' }),
              omitEmpty: true,
              hidden: row => (row.source || 'field') !== 'field'
            },
            {
              key: 'param',
              label: t('props.eventtimeline.markerParam', { defaultValue: 'Parameter' }),
              omitEmpty: true,
              hidden: row => row.source !== 'param'
            },
            {
              key: 'value',
              label: t('props.eventtimeline.markerValue', { defaultValue: 'Value (ISO time)' }),
              omitEmpty: true,
              hidden: row => row.source !== 'value'
            },
            { key: 'color', label: t('props.panel.colColour', { defaultValue: 'Colour' }), type: 'color', placeholder: 'critical', omitEmpty: true }
          ]}
        />
      </PropSection>

      <PropSection
        id="eventtimeline.range"
        icon={<CalendarRange />}
        title={t('props.eventtimeline.sectionRange', { defaultValue: 'Time range & zoom' })}
        summary={[
          p.timeZone || browserTimeZone(),
          p.defaultDays ? t('props.eventtimeline.summaryDays', { defaultValue: '{{count}} days', count: Number(p.defaultDays) }) : '',
          p.fromParam && p.toParam ? `\${param.${p.fromParam}} – \${param.${p.toParam}}` : ''
        ]
          .filter(Boolean)
          .join(' · ')}
      >
        <PropRow>
          <PropField label={t('props.eventtimeline.timeZone', { defaultValue: 'Time zone' })}>
            <input type="text" value={p.timeZone || ''} placeholder={browserTimeZone()} onChange={e => set('timeZone', e.target.value)} />
          </PropField>
          <PropField
            label={t('props.eventtimeline.defaultDays', { defaultValue: 'Days shown at start' })}
            hint={t('props.eventtimeline.defaultDaysHint', { defaultValue: 'Empty = fit all events.' })}
          >
            <input type="number" min={1} max={1825} value={p.defaultDays || ''} onChange={e => set('defaultDays', e.target.value)} />
          </PropField>
        </PropRow>
        <ToggleField
          label={t('props.eventtimeline.showRangePicker', { defaultValue: 'Time range picker (presets and own range)' })}
          checked={on('showRangeControl', true)}
          onChange={c => set('showRangeControl', c ? 'true' : 'false')}
        />
        <PropRow>
          <PropField label={t('props.eventtimeline.fromParam', { defaultValue: 'Writes "from" to parameter' })}>
            <input type="text" value={p.fromParam || ''} placeholder="from" onChange={e => set('fromParam', e.target.value)} />
          </PropField>
          <PropField label={t('props.eventtimeline.toParam', { defaultValue: 'Writes "to" to parameter' })}>
            <input type="text" value={p.toParam || ''} placeholder="to" onChange={e => set('toParam', e.target.value)} />
          </PropField>
        </PropRow>
        <ToggleField
          label={t('props.eventtimeline.zoom', { defaultValue: 'Zoom and pan (pinch, Ctrl+wheel, drag)' })}
          checked={on('zoom', true)}
          onChange={c => set('zoom', c ? 'true' : 'false')}
        />
      </PropSection>

      <PropSection
        id="eventtimeline.tooltip"
        icon={<MessageSquare />}
        title={t('props.eventtimeline.sectionTooltip', { defaultValue: 'Tooltip' })}
        summary={
          tips.rows
            .map(r => r.label || r.field)
            .filter(Boolean)
            .join(', ') || t('props.eventtimeline.tooltipDefault', { defaultValue: 'Time, label, category' })
        }
      >
        <JsonListEditor
          label={t('props.eventtimeline.tooltipFields', { defaultValue: 'Further fields' })}
          value={p.tooltipFields || ''}
          onChange={json => set('tooltipFields', json)}
          maxRows={20}
          newRow={() => ({ field: '', label: '' })}
          columns={[
            { key: 'field', label: t('props.panel.colField', { defaultValue: 'Field' }), type: 'field' },
            { key: 'label', label: t('props.panel.colLabel', { defaultValue: 'Label' }), placeholder: 't:…', omitEmpty: true },
            {
              key: 'format',
              label: t('props.eventtimeline.labelFormat', { defaultValue: 'Label format' }),
              type: 'select',
              options: formatOptions,
              omitEmpty: true
            }
          ]}
        />
      </PropSection>

      <PropSection
        id="eventtimeline.click"
        icon={<MousePointerClick />}
        title={t('props.eventtimeline.sectionClick', { defaultValue: 'Click on an event' })}
        summary={
          action === 'link'
            ? pageLinkSummary(p.link) || t('props.eventtimeline.clickLink', { defaultValue: 'Open page' })
            : action === 'param'
              ? `\${param.${p.selectionParam || '…'}}`
              : action === 'none'
                ? t('props.panel.none', { defaultValue: 'None' })
                : t('props.eventtimeline.clickSelect', { defaultValue: 'Selects the row' })
        }
      >
        <SegmentedControl
          label={t('props.eventtimeline.clickAction', { defaultValue: 'Action' })}
          value={action}
          layout="stacked"
          onChange={v => set('clickAction', v)}
          options={[
            { value: 'select', label: t('props.eventtimeline.clickSelect', { defaultValue: 'Selects the row' }) },
            { value: 'param', label: t('props.eventtimeline.clickParam', { defaultValue: 'Sets a page parameter' }) },
            { value: 'link', label: t('props.eventtimeline.clickLink', { defaultValue: 'Open page' }) },
            { value: 'none', label: t('props.panel.none', { defaultValue: 'None' }) }
          ]}
        />
        {action === 'param' && (
          <PropRow>
            <PropField label={t('props.eventtimeline.selectionParam', { defaultValue: 'Parameter' })}>
              <input type="text" value={p.selectionParam || ''} placeholder="order_id" onChange={e => set('selectionParam', e.target.value)} />
            </PropField>
            <PropField label={t('props.eventtimeline.selectionField', { defaultValue: 'Value from field' })}>
              <input type="text" value={p.selectionField || ''} placeholder="order_id" onChange={e => set('selectionField', e.target.value)} />
            </PropField>
          </PropRow>
        )}
        {action === 'link' && (
          <PageLinkEditor
            label={t('props.statetimeline.linkTarget', { defaultValue: 'Target page' })}
            value={p.link || ''}
            onChange={json => set('link', json)}
          />
        )}
      </PropSection>
    </>
  );
};

export default EventTimelineProperties;
