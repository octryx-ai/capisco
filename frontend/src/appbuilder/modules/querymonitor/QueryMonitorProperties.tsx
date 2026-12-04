import React from 'react';
import { Timer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ComponentPropertiesProps } from '../registry';
import { PropField } from '../../components/props/PropField';
import { PropRow } from '../../components/props/PropRow';
import { PropSection } from '../../components/props/PropSection';
import { PropTitleSlot } from '../../components/props/frameContext';

/** Query monitor: title and the two warning thresholds (stored as numbers). */
export const QueryMonitorProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const set = (key: string, value: number) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const slow = p.slowThresholdMs ?? 1000,
    verySlow = p.verySlowThresholdMs ?? 3000;
  return (
    <PropSection
      id="querymonitor.thresholds"
      defaultOpen
      icon={<Timer />}
      title={t('props.querymonitor.sectionThresholds', { defaultValue: 'Warning thresholds' })}
      summary={`${slow} ms · ${verySlow} ms`}
    >
      <PropTitleSlot />
      <PropRow>
        <PropField label={t('props.querymonitor.slowFrom', { defaultValue: 'Slow from' })} unit="ms">
          <input type="number" min={0} value={slow} onChange={event => set('slowThresholdMs', Number(event.target.value))} />
        </PropField>
        <PropField label={t('props.querymonitor.verySlowFrom', { defaultValue: 'Very slow from' })} unit="ms">
          <input type="number" min={0} value={verySlow} onChange={event => set('verySlowThresholdMs', Number(event.target.value))} />
        </PropField>
      </PropRow>
    </PropSection>
  );
};
