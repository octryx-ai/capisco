import { Globe2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { RecordConfigEditor } from '../RecordConfigEditor';
import { RecordProperties, recordSetter } from '../RecordProperties';
import { PropField, PropSection, SegmentedControl, ToggleField } from '../../components/props';
import { parseJsonList } from '../../components/props/list/jsonList';

/** Country context: the shared record settings, map or list display, and the optional context summary. */
export function CountryContextProperties(p: ComponentPropertiesProps) {
  const { t } = useTranslation();
  const props = p.component.properties || {};
  const set = recordSetter(p);
  const mode = props.displayMode || 'map';
  const modes: Record<string, string> = { map: t('workbench.countryMapMode'), list: t('workbench.countryListMode') };
  const summaryFields = parseJsonList(props.fields || '[]');
  return (
    <RecordProperties
      {...p}
      configKey="roles"
      configLabel={t('workbench.countryRoles', { defaultValue: 'Country roles (JSON: label, field, color)' })}
      displaySummary={[modes[mode] || mode, mode === 'map' ? `${props.mapHeight || 280} px` : ''].filter(Boolean).join(' · ')}
      extras={
        <>
          <SegmentedControl
            label={t('workbench.countryDisplayMode')}
            value={mode}
            options={Object.entries(modes).map(([value, label]) => ({ value, label }))}
            onChange={value => set('displayMode', value)}
          />
          <PropField label={t('props.record.mapHeight', { defaultValue: 'Map height' })} unit="px">
            <input type="number" min={160} max={800} value={props.mapHeight || 280} onChange={e => set('mapHeight', Number(e.target.value))} />
          </PropField>
          <ToggleField
            label={t('workbench.countryLabels', { defaultValue: 'Show ISO country codes' })}
            checked={props.showLabels === true}
            onChange={checked => set('showLabels', checked)}
          />
          <PropField label={t('workbench.countryReference', { defaultValue: 'Country reference list ID (optional)' })}>
            <input type="text" value={props.referenceListId || ''} onChange={e => set('referenceListId', e.target.value)} />
          </PropField>
          <PropField label={t('workbench.sourceNotice', { defaultValue: 'Source notice' })}>
            <input value={props.sourceNotice || ''} onChange={e => set('sourceNotice', e.target.value)} />
          </PropField>
        </>
      }
      sections={
        <PropSection
          id="countrycontext.summary"
          icon={<Globe2 />}
          title={t('props.record.contextSummary', { defaultValue: 'Context summary' })}
          summary={
            summaryFields.invalid
              ? t('props.record.invalidList', { defaultValue: 'Invalid list' })
              : summaryFields.rows.length
                ? t('props.panel.listCount', { defaultValue: '{{count}} entries', count: summaryFields.rows.length })
                : t('props.panel.none', { defaultValue: 'None' })
          }
        >
          <PropField label={t('workbench.contextSummaryTitle', { defaultValue: 'Context summary title' })}>
            <input value={props.summaryTitle || ''} onChange={e => set('summaryTitle', e.target.value)} />
          </PropField>
          <RecordConfigEditor
            value={props.fields || '[]'}
            configKey="fields"
            label={t('workbench.contextSummary', { defaultValue: 'Optional context summary fields' })}
            queryName={props.queryName}
            onChange={value => set('fields', value)}
          />
        </PropSection>
      }
    />
  );
}
