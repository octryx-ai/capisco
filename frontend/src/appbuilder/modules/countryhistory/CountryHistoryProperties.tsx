import { Map, SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ComponentPropertiesProps } from '../registry';
import { DataSourceSection } from '../../components/props/data/DataSourceSection';
import { PropField } from '../../components/props/PropField';
import { PropRow } from '../../components/props/PropRow';
import { PropSection } from '../../components/props/PropSection';
import { PropTitleSlot } from '../../components/props/frameContext';

/** Country history: page query, the columns it reads, map size. */
export function CountryHistoryProperties({ component, containerId, onUpdateComponent, datasets }: ComponentPropertiesProps) {
  const { t } = useTranslation();
  const p = component.properties || {};
  const update = (key: string, value: string) => onUpdateComponent(component.id, containerId, { properties: { ...p, [key]: value } });
  const text = (key: string, label: string) => (
    <PropField key={key} label={label}>
      <input type="text" value={p[key] || ''} onChange={e => update(key, e.target.value)} />
    </PropField>
  );
  return (
    <>
      <DataSourceSection
        id="countryhistory.data"
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        ownQuery={false}
        labels={{ pageQuery: t('props.graph.pageQuery'), pageQueryNone: '—' }}
      />
      <PropSection
        id="countryhistory.fields"
        defaultOpen
        icon={<SlidersHorizontal />}
        title={t('props.panel.fieldsSection', { defaultValue: 'Fields & display' })}
        summary={[p.countryField, p.timeField, p.timeZone].filter(Boolean).join(' · ')}
      >
        <PropTitleSlot />
        <PropRow>
          {text('countryField', t('countryHistory.config.countryField'))}
          {text('timeField', t('countryHistory.config.timeField'))}
        </PropRow>
        <PropRow>
          {text('observationIdField', t('countryHistory.config.observationIdField'))}
          {text('roleField', t('countryHistory.config.roleField'))}
        </PropRow>
        <PropRow>
          {text('timeZone', t('countryHistory.config.timeZone'))}
          {text('referenceListId', t('countryHistory.config.referenceListId'))}
        </PropRow>
      </PropSection>
      <PropSection
        id="countryhistory.map"
        icon={<Map />}
        title={t('props.countryhistory.sectionMap', { defaultValue: 'Map' })}
        summary={p.mapHeight ? `${p.mapHeight} px` : ''}
      >
        <PropField label={t('countryHistory.config.mapHeight')}>
          <input type="number" min={200} max={800} value={p.mapHeight || ''} onChange={e => update('mapHeight', e.target.value)} />
        </PropField>
      </PropSection>
    </>
  );
}
