import React from 'react';
import { AppWindow, Zap } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { displayText, PropField, PropSection, PropTitleSlot, ToggleField, translationHint } from '../../components/props';

/** Dialog: title, content (the frame's content field), size and closing; the events that open and close it. */
export const ModalProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const updateProperty = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  const flag = (key: string) => String(props[key] ?? 'true') === 'true';

  return (
    <>
      <PropSection
        id="modal.dialog"
        defaultOpen
        icon={<AppWindow />}
        title={t('props.modal.sectionDialog', { defaultValue: 'Dialog' })}
        summary={[displayText(props.title, t as any), props.width ? `${props.width} px` : ''].filter(Boolean).join(' · ')}
      >
        <PropField
          label={t('props.common.titleWithTKeyAndPlaceholders', { defaultValue: 'Title ("t:key" for i18n, placeholders allowed)' })}
          hint={translationHint(props.title, t as any) || undefined}
        >
          <input type="text" value={props.title || ''} onChange={event => updateProperty('title', event.target.value)} />
        </PropField>
        <PropTitleSlot />
        <ToggleField
          label={t('props.renderHtml', { defaultValue: 'Render the content as HTML (sanitised)' })}
          checked={flag('contentIsHtml')}
          onChange={checked => updateProperty('contentIsHtml', checked ? 'true' : 'false')}
        />
        <PropField label={t('props.modal.width', { defaultValue: 'Width' })} unit="px">
          <input type="number" value={props.width ?? ''} placeholder="480" onChange={event => updateProperty('width', event.target.value)} />
        </PropField>
        <PropField label={t('props.modal.closeLabel', { defaultValue: 'Text of the close button' })}>
          <input
            type="text"
            value={props.closeLabel || ''}
            placeholder={t('props.common.close', { defaultValue: 'Close' })}
            onChange={event => updateProperty('closeLabel', event.target.value)}
          />
        </PropField>
        <ToggleField
          label={t('props.modal.closeOnOverlay', { defaultValue: 'A click on the overlay closes the dialog' })}
          checked={flag('closeOnOverlay')}
          onChange={checked => updateProperty('closeOnOverlay', checked ? 'true' : 'false')}
        />
      </PropSection>
      <PropSection
        id="modal.events"
        icon={<Zap />}
        title={t('props.modal.sectionEvents', { defaultValue: 'Open & close' })}
        summary={[props.openOn || 'appbuilder-open-modal', props.closeOn].filter(Boolean).join(' · ')}
      >
        <PropField
          label={t('props.modal.openEvent', { defaultValue: 'Open on event' })}
          hint={t('props.modal.openEventHint', {
            defaultValue: 'An event with detail.target = "{{id}}" opens this dialog (without a target: all of them).',
            id: component.id
          })}
        >
          <input type="text" value={props.openOn || ''} placeholder="appbuilder-open-modal" onChange={event => updateProperty('openOn', event.target.value)} />
        </PropField>
        <PropField label={t('props.modal.closeEvent', { defaultValue: 'Close on event' })}>
          <input
            type="text"
            value={props.closeOn || ''}
            placeholder="appbuilder-close-modal"
            onChange={event => updateProperty('closeOn', event.target.value)}
          />
        </PropField>
      </PropSection>
    </>
  );
};
