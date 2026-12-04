import React from 'react';
import { Zap } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropRow, PropSection } from '../../../components/props';

/** The event that opens a tab, the detail properties it reads, and how to dispatch it. */
export const OpenEventSection: React.FC<{ p: Record<string, any>; updateProperty: (key: string, value: string) => void }> = ({ p, updateProperty }) => {
  const { t } = useTranslation();
  const eventName = p.listenToEvent || 'openNewTab';
  const idParameter = p.idParameter || 'id_key';

  return (
    <PropSection
      id="dynamictabs.event"
      icon={<Zap />}
      title={t('props.dynamictabs.eventSettings', { defaultValue: 'Event settings' })}
      summary={`${eventName} · ${idParameter}`}
    >
      <PropField
        label={t('props.dynamictabs.listenToEvent', { defaultValue: 'Listen to event' })}
        hint={t('props.dynamictabs.eventNameHint', { defaultValue: 'Custom event name to listen for when opening new tabs' })}
      >
        <input type="text" value={eventName} onChange={event => updateProperty('listenToEvent', event.target.value)} />
      </PropField>
      <PropRow>
        <PropField
          label={t('props.dynamictabs.idParameter', { defaultValue: 'ID parameter' })}
          hint={t('props.dynamictabs.idParameterHint', { defaultValue: 'Property name to use for tab parameter value' })}
        >
          <input type="text" value={idParameter} onChange={event => updateProperty('idParameter', event.target.value)} />
        </PropField>
        <PropField
          label={t('props.dynamictabs.nameParameter', { defaultValue: 'Name parameter' })}
          hint={t('props.dynamictabs.nameParameterHint', { defaultValue: 'Property name to use for tab display title' })}
        >
          <input type="text" value={p.nameParameter || 'name'} onChange={event => updateProperty('nameParameter', event.target.value)} />
        </PropField>
      </PropRow>
      <p className="apb-prop-note">{t('props.dynamictabs.howToUseHint', { defaultValue: 'Tabs can be opened by dispatching a custom event:' })}</p>
      <pre className="apb-prop-code" style={{ margin: 0, overflow: 'auto', whiteSpace: 'pre', fontSize: 'var(--apb-text-meta)' }}>
        {`document.dispatchEvent(new CustomEvent('${eventName}', {
  detail: { ${idParameter}: "value-to-query" }
}));`}
      </pre>
      <p className="apb-prop-note">
        <strong>{t('props.dynamictabs.noteLabel', { defaultValue: 'Note:' })}</strong>{' '}
        {t('props.dynamictabs.note', {
          defaultValue: 'Tabs are named after the parameter value to ensure uniqueness. Add a ContentViewTable component to display record details.'
        })}
      </p>
    </PropSection>
  );
};
