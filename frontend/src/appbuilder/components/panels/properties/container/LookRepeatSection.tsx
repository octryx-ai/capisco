import React from 'react';
import { Palette, Repeat } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropRow, PropSection } from '../../../props';
import type { ContainerSectionProps } from './containerTypes';

/** Look of the container and when it shows. */
export const LookSection: React.FC<ContainerSectionProps> = ({ container, update }) => {
  const { t } = useTranslation();
  const appearance: Record<string, string> = {
    plain: t('editor.appearancePlain', { defaultValue: 'Plain' }),
    card: t('editor.appearanceCard', { defaultValue: 'Card' }),
    panel: t('editor.appearancePanel', { defaultValue: 'Framed section' }),
    row: t('editor.appearanceRow', { defaultValue: 'List row' }),
    'list-head': t('editor.appearanceListHead', { defaultValue: 'List header' }),
    empty: t('editor.appearanceEmpty', { defaultValue: 'Empty state (centred)' })
  };
  const current = container.appearance || 'plain';
  return (
    <PropSection
      id="container.look"
      icon={<Palette />}
      title={t('props.panel.appearance', { defaultValue: 'Appearance' })}
      summary={[appearance[current] || current, container.visibleWhen ? t('properties.panel.summaryCondition', { defaultValue: 'Condition' }) : '']
        .filter(Boolean)
        .join(' · ')}
    >
      <PropField label={t('editor.appearance', { defaultValue: 'Appearance' })}>
        <select value={current} onChange={event => update({ appearance: event.target.value === 'plain' ? undefined : event.target.value })}>
          {Object.entries(appearance).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
          {!appearance[current] && <option value={current}>{current}</option>}
        </select>
      </PropField>
      <PropField
        label={t('props.container.visibleWhen', { defaultValue: 'Show only when (binding)' })}
        hint={t('props.container.visibleWhenHint', {
          defaultValue: 'Empty = always. Example: {{example}}',
          example: '{{queries.orders.data.length === 0}}',
          interpolation: { escapeValue: false }
        })}
      >
        <input
          type="text"
          value={container.visibleWhen || ''}
          placeholder="{{params.modelOperationId}}"
          onChange={event => update({ visibleWhen: event.target.value.trim() || undefined })}
        />
      </PropField>
    </PropSection>
  );
};

/** One instance of the container per row of a page query. */
export const RepeatSection: React.FC<ContainerSectionProps> = ({ container, update }) => {
  const { t } = useTranslation();
  const repeating = !!container.repeatQuery;
  return (
    <PropSection
      id="container.repeat"
      icon={<Repeat />}
      title={t('props.container.sectionRepeat', { defaultValue: 'Repetition' })}
      summary={
        repeating
          ? [container.repeatQuery, container.repeatLimit ? `≤ ${container.repeatLimit}` : ''].filter(Boolean).join(' · ')
          : t('props.container.summaryOnce', { defaultValue: 'Shown once' })
      }
    >
      <PropField label={t('editor.repeatQuery', { defaultValue: 'Repeat per row of query (widgets read row.<field>)' })}>
        <input
          type="text"
          value={container.repeatQuery || ''}
          placeholder="results"
          onChange={event => update({ repeatQuery: event.target.value.trim() || undefined })}
        />
      </PropField>
      {repeating && (
        <>
          <PropField label={t('editor.repeatKeyField', { defaultValue: 'Key field (stable identity)' })}>
            <input type="text" value={container.repeatKeyField || ''} onChange={event => update({ repeatKeyField: event.target.value.trim() || undefined })} />
          </PropField>
          <PropRow>
            <PropField label={t('editor.repeatLimit', { defaultValue: 'At most (default 50)' })}>
              <input
                type="number"
                min={1}
                max={500}
                value={container.repeatLimit ?? ''}
                onChange={event => update({ repeatLimit: event.target.value ? Number(event.target.value) : undefined })}
              />
            </PropField>
            <PropField label={t('editor.repeatPageSize', { defaultValue: 'Per page (empty = no paging)' })}>
              <input
                type="number"
                min={1}
                max={100}
                value={container.repeatPageSize ?? ''}
                onChange={event => update({ repeatPageSize: event.target.value ? Number(event.target.value) : undefined })}
              />
            </PropField>
          </PropRow>
          <PropField label={t('editor.repeatLayout', { defaultValue: 'Arrange instances' })}>
            <select
              value={container.repeatLayout || 'stacked'}
              onChange={event => update({ repeatLayout: event.target.value === 'inline' ? 'inline' : undefined })}
            >
              <option value="stacked">{t('editor.repeatLayoutStacked', { defaultValue: 'Below one another' })}</option>
              <option value="inline">{t('editor.repeatLayoutInline', { defaultValue: 'Side by side (wrapping)' })}</option>
            </select>
          </PropField>
          <PropField label={t('editor.repeatEmptyText', { defaultValue: 'Text when there are no rows' })}>
            <input type="text" value={container.repeatEmptyText || ''} onChange={event => update({ repeatEmptyText: event.target.value || undefined })} />
          </PropField>
        </>
      )}
    </PropSection>
  );
};
