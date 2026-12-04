import React from 'react';
import { Database } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropSection } from '../../../components/props';
import type { FormSchema } from '../types';
import { pairsFromText, pairsText } from './pairs';

/** The record the form edits (context query, identity, revision, selection scope) and what reloads after success. */
export const ContextSection: React.FC<{ schema: FormSchema; pageQueryNames: string[]; updateSchema: (updates: Partial<FormSchema>) => void }> = ({
  schema,
  pageQueryNames,
  updateSchema
}) => {
  const { t } = useTranslation();
  const context = schema.context;
  const setContext = (updates: Partial<NonNullable<FormSchema['context']>>) => updateSchema({ context: { ...context!, ...updates } });

  return (
    <PropSection
      id="formbuilder.context"
      defaultOpen={!!context}
      icon={<Database />}
      title={t('props.formbuilder.context', { defaultValue: 'Record context' })}
      summary={[context?.queryName || t('props.formbuilder.noContext', { defaultValue: 'Without record context' }), (schema.refreshQueries || []).join(', ')]
        .filter(Boolean)
        .join(' · ')}
    >
      <PropField label={t('props.formbuilder.contextQuery', { defaultValue: 'Context query' })}>
        <select
          value={context?.queryName || ''}
          onChange={event =>
            updateSchema({
              context: event.target.value
                ? { ...(context || { keyFields: [], revisionField: 'revision', minRevision: 0, matchParams: {} }), queryName: event.target.value }
                : undefined
            })
          }
        >
          <option value="">{t('props.formbuilder.noContext', { defaultValue: 'Without record context' })}</option>
          {context?.queryName && !pageQueryNames.includes(context.queryName) && <option value={context.queryName}>{context.queryName}</option>}
          {pageQueryNames.map(name => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </PropField>
      {context && (
        <>
          <PropField label={t('props.formbuilder.identityFields', { defaultValue: 'Identity fields (comma separated)' })}>
            <input
              type="text"
              value={context.keyFields.join(',')}
              onChange={event => setContext({ keyFields: event.target.value.split(',').map(s => s.trim()) })}
            />
          </PropField>
          <PropField label={t('props.formbuilder.revisionField', { defaultValue: 'Revision field' })}>
            <input type="text" value={context.revisionField} onChange={event => setContext({ revisionField: event.target.value })} />
          </PropField>
          <PropField label={t('props.formbuilder.matchParams', { defaultValue: 'Selection binding (source field=page parameter)' })}>
            <input
              type="text"
              key={JSON.stringify(context.matchParams)}
              defaultValue={pairsText(context.matchParams)}
              onBlur={event => setContext({ matchParams: pairsFromText(event.target.value) })}
            />
          </PropField>
          <PropField label={t('props.formbuilder.selectionOwner', { defaultValue: 'Selection table ID (optional)' })}>
            <input
              type="text"
              value={context.selection?.owner || ''}
              onChange={event =>
                setContext({ selection: event.target.value ? { owner: event.target.value, matchFields: context.selection?.matchFields || {} } : undefined })
              }
            />
          </PropField>
          {context.selection && (
            <PropField label={t('props.formbuilder.selectionMatch', { defaultValue: 'Selection scope (context field=selected row field)' })}>
              <input
                type="text"
                key={JSON.stringify(context.selection.matchFields)}
                defaultValue={pairsText(context.selection.matchFields)}
                onBlur={event => setContext({ selection: { ...context.selection!, matchFields: pairsFromText(event.target.value) } })}
              />
            </PropField>
          )}
          <p className="apb-prop-note">
            {t('props.formbuilder.contextHint', { defaultValue: 'One complete record is required. Selection or revision changes reset the form.' })}
          </p>
        </>
      )}
      <PropField label={t('props.formbuilder.refreshQueries', { defaultValue: 'Reload after success (query names)' })}>
        <input
          type="text"
          value={(schema.refreshQueries || []).join(',')}
          onChange={event =>
            updateSchema({
              refreshQueries: event.target.value
                .split(',')
                .map(s => s.trim())
                .filter(Boolean)
            })
          }
        />
      </PropField>
    </PropSection>
  );
};
