import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link2, Palette, SlidersHorizontal } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, KeyValueEditor, PageLinkEditor, PropField, PropRow, PropSection, PropTitleSlot } from '../../components/props';
import { parseKeyValue } from '../../components/props/keyvalue/keyValue';
import { pageLinkSummary } from '../../components/props/keyvalue/PageLinkEditor';

/** Status tokens the runtime maps onto the theme's status colours; any CSS colour works too. */
const STATUS_TOKENS = ['good', 'warning', 'serious', 'critical'];

export const StateTimelineProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const updateProperty = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  const events = props.display === 'events';
  const colours = parseKeyValue(props.stateColors);
  const fieldsSummary =
    [props.entityField, props.stateField, props.timeField].filter(Boolean).join(' · ') ||
    t('props.panel.summaryNotConfigured', { defaultValue: 'Not configured' });

  return (
    <>
      <DataSourceSection
        id="statetimeline.data"
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        rowLimit
        selectionSource
        labels={{
          sql: t('props.common.sqlQueryBraces', { defaultValue: 'SQL query (with {{...}}/${field} placeholders)' }),
          sqlHint: t('props.statetimeline.queryHint', { defaultValue: 'One state change per row: track, status and start time.' }),
          rowLimit: t('props.common.rowLimitQuery', { defaultValue: 'Row limit of the query' })
        }}
      />
      <PropSection
        id="statetimeline.fields"
        defaultOpen
        icon={<SlidersHorizontal />}
        title={t('props.panel.fieldsSection', { defaultValue: 'Fields & display' })}
        summary={fieldsSummary}
      >
        <PropTitleSlot />
        <PropRow>
          <PropField label={t('props.statetimeline.trackField', { defaultValue: 'Track field (entity)' })}>
            <input
              type="text"
              value={props.entityField || ''}
              placeholder={t('props.statetimeline.trackPlaceholder', { defaultValue: 'e.g. machine' })}
              onChange={event => updateProperty('entityField', event.target.value)}
            />
          </PropField>
          <PropField label={t('props.common.statusField', { defaultValue: 'Status field' })}>
            <input
              type="text"
              value={props.stateField || ''}
              placeholder={t('props.common.egStatus', { defaultValue: 'e.g. status' })}
              onChange={event => updateProperty('stateField', event.target.value)}
            />
          </PropField>
        </PropRow>
        <PropField
          label={t('props.statetimeline.timeField', { defaultValue: 'Time field (start of the status)' })}
          hint={t('props.statetimeline.timeFieldHint', {
            defaultValue:
              'ISO date or a parsable time value. The segment ends at the next change of the same track; the last one runs to the maximum of all times.'
          })}
        >
          <input
            type="text"
            value={props.timeField || ''}
            placeholder={t('props.common.egTimestamp', { defaultValue: 'e.g. timestamp' })}
            onChange={event => updateProperty('timeField', event.target.value)}
          />
        </PropField>
        <PropField label={t('props.statetimeline.display', { defaultValue: 'Display' })}>
          <select value={props.display || 'segments'} onChange={event => updateProperty('display', event.target.value)}>
            <option value="segments">{t('props.statetimeline.displaySegments', { defaultValue: 'Segments (one row per state change)' })}</option>
            <option value="events">{t('props.statetimeline.displayEvents', { defaultValue: 'Events (one dot per row)' })}</option>
          </select>
        </PropField>
        {events && (
          <PropRow>
            <PropField label={t('props.statetimeline.markerField', { defaultValue: 'Flag field (optional)' })}>
              <input
                type="text"
                value={props.markerField || ''}
                placeholder={t('props.statetimeline.markerPlaceholder', { defaultValue: 'e.g. change' })}
                onChange={event => updateProperty('markerField', event.target.value)}
              />
            </PropField>
            <PropField label={t('props.statetimeline.detailField', { defaultValue: 'Tooltip field (optional)' })}>
              <input type="text" value={props.detailField || ''} onChange={event => updateProperty('detailField', event.target.value)} />
            </PropField>
          </PropRow>
        )}
        <PropField
          label={t('props.statetimeline.trackLimit', { defaultValue: 'Track limit' })}
          hint={t('props.statetimeline.trackLimitHint', {
            defaultValue: 'Above the limit the first tracks in data order are kept; the notice names the capping.'
          })}
        >
          <input
            type="text"
            inputMode="numeric"
            value={props.maxTracks || ''}
            placeholder="20"
            onChange={event => updateProperty('maxTracks', event.target.value)}
          />
        </PropField>
        <PropField
          label={t('props.visualization.chartHeight', { defaultValue: 'Drawing height' })}
          unit="px"
          hint={t('props.visualization.chartHeightHint', { defaultValue: 'Used when the tile has no fixed height; a tile with a fixed height is filled.' })}
        >
          <input
            type="number"
            min={80}
            value={props.chartHeight || ''}
            placeholder="280"
            onChange={event => updateProperty('chartHeight', event.target.value)}
          />
        </PropField>
      </PropSection>
      <PropSection
        id="statetimeline.colours"
        icon={<Palette />}
        title={t('props.statetimeline.sectionColours', { defaultValue: 'Colours per state' })}
        summary={
          colours.invalid
            ? t('props.common.jsonUnreadable', { defaultValue: 'JSON cannot be read' })
            : props.colorField
            ? t('props.statetimeline.summaryByValue', { defaultValue: 'By value of {{field}}', field: props.colorField })
            : colours.entries.length
              ? colours.entries.map(entry => entry.key).join(', ')
              : t('props.statetimeline.summaryPalette', { defaultValue: 'Palette' })
        }
      >
        <PropField
          label={t('props.statetimeline.colorField', { defaultValue: 'Colour by value (numeric field, optional)' })}
          hint={t('props.statetimeline.colorFieldHint', {
            defaultValue: 'Colours segments and dots on a sequential scale from the smallest to the largest value; the state colours below then do not apply.'
          })}
        >
          <input
            type="text"
            value={props.colorField || ''}
            placeholder={t('props.statetimeline.colorFieldPlaceholder', { defaultValue: 'e.g. utilisation' })}
            onChange={event => updateProperty('colorField', event.target.value)}
          />
        </PropField>
        <KeyValueEditor
          label={t('props.statetimeline.stateColorsList', { defaultValue: 'State → colour' })}
          hint={t('props.statetimeline.stateColorsHint', {
            defaultValue: 'State value -> good, warning, serious, critical or a CSS colour. Other states keep the palette.'
          })}
          value={props.stateColors || ''}
          onChange={json => updateProperty('stateColors', json)}
          keyLabel={t('props.panel.colStatus', { defaultValue: 'Status' })}
          keyPlaceholder="ok"
          valueLabel={t('props.panel.colColour', { defaultValue: 'Colour' })}
          valuePlaceholder="good"
          valueSuggestions={STATUS_TOKENS}
        />
      </PropSection>
      <PropSection
        id="statetimeline.link"
        icon={<Link2 />}
        title={
          events
            ? t('props.statetimeline.sectionLink', { defaultValue: 'Dot opens page' })
            : t('props.statetimeline.sectionSegmentLink', { defaultValue: 'Segment opens page' })
        }
        summary={pageLinkSummary(props.link) || t('props.panel.none', { defaultValue: 'None' })}
      >
        <PageLinkEditor
          label={t('props.statetimeline.linkTarget', { defaultValue: 'Target page' })}
          value={props.link || ''}
          onChange={json => updateProperty('link', json)}
        />
      </PropSection>
    </>
  );
};

export default StateTimelineProperties;
