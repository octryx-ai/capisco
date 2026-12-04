import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { RecordProperties, recordSetter } from '../RecordProperties';
import { PropField, SegmentedControl } from '../../components/props';

/** Record milestones: the shared record settings plus the display time zone. */
export function RecordTimelineProperties(p: ComponentPropertiesProps) {
  const { t } = useTranslation();
  const set = recordSetter(p);
  const timeZone = p.component.properties?.timeZone || '';
  const look = String(p.component.properties?.timelineStyle || '') === 'outline' ? 'outline' : 'classic';
  return (
    <RecordProperties
      {...p}
      configKey="milestones"
      configLabel={t('workbench.milestonesConfig', { defaultValue: 'Milestones (JSON: field, label, planned)' })}
      displaySummary={timeZone || t('props.record.browserTimeZone', { defaultValue: 'Browser time zone' })}
      extras={
        <>
          <PropField
            label={t('props.record.timeZone', { defaultValue: 'Display time zone' })}
            hint={t('props.record.timeZoneHint', { defaultValue: 'IANA name, e.g. Europe/Paris. Empty: the browser time zone.' })}
          >
            <input value={timeZone} placeholder="Europe/Paris" onChange={e => set('timeZone', e.target.value)} />
          </PropField>
          <SegmentedControl
            label={t('props.timeline.look', { defaultValue: 'Look' })}
            value={look}
            onChange={v => set('timelineStyle', v === 'outline' ? 'outline' : '')}
            options={[
              { value: 'outline', label: t('props.timeline.lookOutline', { defaultValue: 'Outline' }) },
              { value: 'classic', label: t('props.timeline.lookClassic', { defaultValue: 'Classic' }) }
            ]}
          />
        </>
      }
    />
  );
}
