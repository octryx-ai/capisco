import React from 'react';
import { History, Link2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { PropField } from '../../components/props/PropField';
import { PropSection } from '../../components/props/PropSection';
import { ToggleField } from '../../components/props/ToggleField';
import { PropTitleSlot } from '../../components/props/frameContext';

/** Properties of the comment widget: the referenced object and the imported history. */
export const CommentProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const set = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  const field = (label: string, key: string, placeholder: string, hint?: string, mono = false) => (
    <PropField label={label} hint={hint}>
      <input
        type="text"
        value={p[key] || ''}
        placeholder={placeholder}
        className={mono ? 'apb-prop-mono' : undefined}
        onChange={e => set(key, e.target.value)}
      />
    </PropField>
  );

  return (
    <>
      <PropSection
        id="comment.object"
        defaultOpen
        icon={<Link2 />}
        title={t('props.comment.sectionObject', { defaultValue: 'Referenced object' })}
        summary={[p.entityKey, p.entityValue].filter(Boolean).join(' = ') || t('props.panel.summaryNotConfigured', { defaultValue: 'Not configured' })}
      >
        <PropTitleSlot />
        {field(
          t('comment.props.entityKey', { defaultValue: 'Key' }),
          'entityKey',
          'record_id',
          t('comment.props.entityKeyHint', { defaultValue: 'Same key as in the external history so both histories match' })
        )}
        {field(
          t('comment.props.entityValue', { defaultValue: 'Value' }),
          'entityValue',
          '${param.record_id}',
          t('comment.props.entityValueHint', { defaultValue: 'Placeholder from page parameter or selected row' })
        )}
        {field(t('comment.props.listenTo', { defaultValue: 'Listens to' }), 'listenTo', 'capiscoSelectedRow')}
        <ToggleField
          label={t('comment.props.deletable', { defaultValue: 'Own notes may be deleted' })}
          checked={p.deletable !== 'false'}
          onChange={checked => set('deletable', checked ? 'true' : 'false')}
        />
      </PropSection>
      <PropSection
        id="comment.history"
        icon={<History />}
        title={t('props.comment.sectionHistory', { defaultValue: 'External history' })}
        summary={
          p.query
            ? [
                p.dataset && t('props.panel.summaryDataset', { defaultValue: 'Dataset {{id}}', id: p.dataset }),
                t('props.panel.summaryOwnSql', { defaultValue: 'own SQL' })
              ]
                .filter(Boolean)
                .join(' · ')
            : t('props.panel.none', { defaultValue: 'None' })
        }
      >
        {field(
          t('comment.props.query', { defaultValue: 'History query (external system, optional)' }),
          'query',
          'SELECT ... FROM comments ...',
          undefined,
          true
        )}
        {field(t('comment.props.dataset', { defaultValue: 'Dataset for the history' }), 'dataset', '2')}
        {field(
          t('comment.props.sourceField', { defaultValue: 'Source column' }),
          'sourceField',
          'source',
          t('comment.props.sourceFieldHint', { defaultValue: 'Names where an entry comes from (e.g. Workflow, Import); empty rows use the source label' })
        )}
        {field(t('comment.props.sourceLabel', { defaultValue: 'Source label' }), 'sourceLabel', t('comment.externalSource', { defaultValue: 'External system' }))}
      </PropSection>
    </>
  );
};
