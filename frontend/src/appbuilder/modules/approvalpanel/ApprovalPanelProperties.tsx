import React from 'react';
import { RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ComponentPropertiesProps } from '../registry';
import { PropField } from '../../components/props/PropField';
import { PropRow } from '../../components/props/PropRow';
import { PropSection } from '../../components/props/PropSection';
import { PropTitleSlot } from '../../components/props/frameContext';

/** Approvals: title, refresh interval, list length and summary fields per request (stored as numbers). */
export const ApprovalPanelProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const set = (key: string, value: number) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const refresh = p.refreshSeconds ?? 60, maxItems = p.maxItems ?? 10;
  return (
    <PropSection id="approvalpanel.list" defaultOpen icon={<RefreshCw />} title={t('props.approvalpanel.sectionList', { defaultValue: 'List' })}
      summary={[Number(refresh) > 0 ? `${refresh} s` : t('props.approvalpanel.summaryNoRefresh', { defaultValue: 'no auto refresh' }),
        t('props.approvalpanel.summaryMax', { defaultValue: 'max. {{count}}', count: maxItems })].join(' · ')}>
      <PropTitleSlot />
      <PropRow>
        <PropField label={t('props.approvalpanel.refreshEvery', { defaultValue: 'Auto refresh' })} unit="s"
          hint={t('props.approvalpanel.refreshOffHint', { defaultValue: '0 = off' })}>
          <input type="number" min={0} value={refresh} onChange={event => set('refreshSeconds', Number(event.target.value))} />
        </PropField>
        <PropField label={t('props.approvalpanel.maxItems', { defaultValue: 'Max. entries' })}>
          <input type="number" min={1} value={maxItems} onChange={event => set('maxItems', Number(event.target.value))} />
        </PropField>
        <PropField label={t('props.approvalpanel.summaryLimit', { defaultValue: 'Summary fields' })}
          hint={t('props.approvalpanel.summaryLimitHint', { defaultValue: 'Empty = all the workflow lists (up to 12)' })}>
          <input type="number" min={1} max={12} value={p.summaryLimit ?? ''} onChange={event => set('summaryLimit', Number(event.target.value))} />
        </PropField>
      </PropRow>
    </PropSection>
  );
};
