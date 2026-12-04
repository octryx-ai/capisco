import React from 'react';
import { FileUp, Link2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { PropField } from '../../components/props/PropField';
import { PropSection } from '../../components/props/PropSection';
import { ToggleField } from '../../components/props/ToggleField';
import { PropTitleSlot } from '../../components/props/frameContext';

/** Properties of the document widget: reference object, upload, allowed types. */
export const DocumentProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const set = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  const field = (label: string, key: string, placeholder: string, hint?: string) => (
    <PropField label={label} hint={hint}>
      <input type="text" value={p[key] || ''} placeholder={placeholder} onChange={e => set(key, e.target.value)} />
    </PropField>
  );
  // Both switches are on unless explicitly "false" (stored as text).
  const toggle = (label: string, key: string) => (
    <ToggleField label={label} checked={p[key] !== 'false'} onChange={checked => set(key, checked ? 'true' : 'false')} />
  );
  const upload = p.showUploadButton !== 'false';

  return (
    <>
      <PropSection
        id="document.object"
        defaultOpen
        icon={<Link2 />}
        title={t('props.comment.sectionObject', { defaultValue: 'Referenced object' })}
        summary={[p.entityKey, p.entityValue].filter(Boolean).join(' = ') || t('props.panel.summaryNotConfigured', { defaultValue: 'Not configured' })}
      >
        <PropTitleSlot />
        {field(
          t('document.props.entityKey', { defaultValue: 'Key' }),
          'entityKey',
          'record_id',
          t('document.props.entityKeyHint', { defaultValue: 'Same key as the notes of this object' })
        )}
        {field(t('document.props.entityValue', { defaultValue: 'Value' }), 'entityValue', '${param.record_id}')}
        {field(t('document.props.listenTo', { defaultValue: 'Listens to' }), 'listenTo', 'capiscoSelectedRow')}
      </PropSection>
      <PropSection
        id="document.files"
        icon={<FileUp />}
        title={t('props.document.sectionFiles', { defaultValue: 'Upload & files' })}
        summary={
          [upload ? t('document.props.showUpload', { defaultValue: 'Offer upload' }) : '', p.allowedExtensions].filter(Boolean).join(' · ') ||
          t('props.panel.none', { defaultValue: 'None' })
        }
      >
        {toggle(t('document.props.showUpload', { defaultValue: 'Offer upload' }), 'showUploadButton')}
        {toggle(t('document.props.allowDelete', { defaultValue: 'Allow delete' }), 'deletable')}
        {field(
          t('document.props.allowedExtensions', { defaultValue: 'Allowed extensions' }),
          'allowedExtensions',
          'pdf,png,csv',
          t('document.props.allowedExtensionsHint', { defaultValue: 'Empty = all' })
        )}
      </PropSection>
    </>
  );
};
