import React from 'react';
import { useTranslation } from 'react-i18next';
import { MessagesSquare, SlidersHorizontal } from 'lucide-react';
import type { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, SpecSection, type FieldItem } from '../../components/props';
import { DEFAULT_FIELDS, type FieldMap } from './conversationModel';
import { ConversationActionSection } from './ConversationActionSection';

/** Conversation settings: the page query, which column feeds which part of an entry, the look, and what Send does. */
export function ConversationProperties(p: ComponentPropertiesProps) {
  const { t } = useTranslation();
  const card = { component: p.component, containerId: p.containerId, onUpdateComponent: p.onUpdateComponent };
  const field = (key: keyof FieldMap, label: string): FieldItem => ({ key, label, placeholder: DEFAULT_FIELDS[key] });

  const fields: FieldItem[] = [
    { kind: 'row', items: [field('idField', t('props.conversation.idField', { defaultValue: 'Id' })), field('timeField', t('props.conversation.timeField', { defaultValue: 'Time' }))] },
    { kind: 'row', items: [field('kindField', t('props.conversation.kindField', { defaultValue: 'Kind' })), field('visibilityField', t('props.conversation.visibilityField', { defaultValue: 'Visibility' }))] },
    { kind: 'row', items: [field('authorField', t('props.conversation.authorField', { defaultValue: 'Author' })), field('addressField', t('props.conversation.addressField', { defaultValue: 'Author address or role' }))] },
    { kind: 'row', items: [field('recipientsField', t('props.conversation.recipientsField', { defaultValue: 'Recipients' })), field('subjectField', t('props.conversation.subjectField', { defaultValue: 'Subject' }))] },
    { kind: 'row', items: [field('bodyField', t('props.conversation.bodyField', { defaultValue: 'Body' })), field('parentField', t('props.conversation.parentField', { defaultValue: 'Parent id' }))] },
    field('attachmentsField', t('props.conversation.attachmentsField', { defaultValue: 'Attachments (JSON list of name and url)' })),
    {
      kind: 'segmented',
      key: 'bodyFormat',
      fallback: 'text',
      label: t('props.conversation.bodyFormat', { defaultValue: 'Body format' }),
      options: [
        { value: 'text', label: t('props.conversation.formatText', { defaultValue: 'Plain text' }) },
        { value: 'markdown', label: t('props.conversation.formatMarkdown', { defaultValue: 'Markdown' }) }
      ],
      hint: t('props.conversation.bodyFormatHint', { defaultValue: 'Markdown is cleaned before display; HTML in a body is always shown as text.' })
    },
    {
      kind: 'code',
      key: 'kindMap',
      rows: 3,
      placeholder: '{"customer":"in","agent":"out"}',
      label: t('props.conversation.kindMap', { defaultValue: 'Own kind values (JSON, optional)' }),
      hint: t('props.conversation.kindMapHint', {
        defaultValue: 'Kinds are in, out, note and event; in, inbound, out, outbound, note, internal, event and system are known already.'
      })
    }
  ];

  const display: FieldItem[] = [
    {
      kind: 'segmented',
      key: 'sortOrder',
      fallback: 'asc',
      label: t('props.common.sortOrder', { defaultValue: 'Sort order' }),
      options: [
        { value: 'asc', label: t('conversation.oldestFirst', { defaultValue: 'Oldest first' }) },
        { value: 'desc', label: t('conversation.newestFirst', { defaultValue: 'Newest first' }) }
      ]
    },
    { kind: 'number', key: 'collapseLines', placeholder: '12', label: t('props.conversation.collapseLines', { defaultValue: 'Fold bodies longer than (lines)' }) },
    {
      kind: 'segmented',
      key: 'density',
      fallback: 'standard',
      label: t('props.conversation.density', { defaultValue: 'Density' }),
      options: [
        { value: 'standard', label: t('props.conversation.densityStandard', { defaultValue: 'Standard' }) },
        { value: 'compact', label: t('props.conversation.densityCompact', { defaultValue: 'Compact' }) }
      ]
    },
    { key: 'emptyText', placeholder: t('conversation.empty', { defaultValue: 'No entries yet' }), label: t('props.common.emptyText', { defaultValue: 'Empty text' }) }
  ];

  return (
    <>
      <DataSourceSection
        id="conversation.data"
        {...card}
        datasets={p.datasets}
        ownQuery={false}
        labels={{
          pageQueryHint: t('props.conversation.queryHint', {
            defaultValue: 'One row per entry. The query decides what a user may read: leave out internal rows for roles that must not see them.'
          })
        }}
      />
      <SpecSection id="conversation.fields" defaultOpen titleSlot icon={<MessagesSquare />} title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })} items={fields} {...card}
        summary={props => [props.bodyField || DEFAULT_FIELDS.bodyField, props.bodyFormat === 'markdown' ? 'Markdown' : ''].filter(Boolean).join(' · ')} />
      <SpecSection id="conversation.display" icon={<SlidersHorizontal />} title={t('props.panel.displaySection', { defaultValue: 'Display' })} items={display} {...card}
        summary={props => (props.sortOrder === 'desc' ? t('conversation.newestFirst', { defaultValue: 'Newest first' }) : t('conversation.oldestFirst', { defaultValue: 'Oldest first' }))} />
      <ConversationActionSection {...p} />
    </>
  );
}
