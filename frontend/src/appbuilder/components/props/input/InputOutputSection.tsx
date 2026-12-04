import React from 'react';
import { ArrowRightFromLine } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField } from '../PropField';
import { PropSection } from '../PropSection';
import { InputUpdate, stateNameOf } from './inputSettings';

export interface InputOutputSectionProps {
  /** Section key, e.g. "input.value". */
  id: string;
  componentId: string;
  p: Record<string, any>;
  update: InputUpdate;
  /** The widget's default-value field (its own control: text, toggle, number ...). */
  defaultField?: React.ReactNode;
  /** Offer the reset key (widgets that restore their default on a key change). */
  resetKey?: boolean;
  /** Offer "writes page parameter" (select). */
  pageParam?: boolean;
  children?: React.ReactNode;
}

/**
 * "Value & output" card of an input widget: the starting value, when it is
 * restored, and where the chosen value goes - the state name queries and other
 * widgets read as ${input.<name>}, a page parameter. Events (on change ...)
 * stay in the frame's Events card.
 */
export const InputOutputSection: React.FC<InputOutputSectionProps> = ({
  id,
  componentId,
  p,
  update,
  defaultField,
  resetKey = false,
  pageParam = false,
  children
}) => {
  const { t } = useTranslation();
  const name = stateNameOf(p, componentId);
  const summary = [
    `\${input.${name}}`,
    pageParam && p.pageParam ? t('props.panel.summaryWritesParam', { defaultValue: '→ parameter {{name}}', name: p.pageParam }) : ''
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <PropSection id={id} defaultOpen icon={<ArrowRightFromLine />} title={t('props.panel.valueOutput', { defaultValue: 'Value & output' })} summary={summary}>
      {defaultField}
      {resetKey && (
        <PropField
          label={t('props.common.resetKey', { defaultValue: 'Reset key (binding)' })}
          hint={t('props.common.resetKeyHelp', {
            defaultValue: 'When this key changes, restore the current default value. Empty keeps the existing behaviour.'
          })}
        >
          <input
            id={`reset-key-${componentId}`}
            type="text"
            value={p.resetKey ?? ''}
            placeholder="{{ params.contextId }}"
            onChange={event => update('resetKey', event.target.value)}
          />
        </PropField>
      )}
      <PropField
        label={t('props.common.stateName', { defaultValue: 'State name (usable as ${input.<name>} in queries)' })}
        hint={t('props.panel.stateNameHint', { defaultValue: 'Read as ${input.{{name}}}.', name, interpolation: { escapeValue: false } })}
      >
        <input type="text" value={p.stateName || ''} placeholder={componentId} onChange={event => update('stateName', event.target.value)} />
      </PropField>
      {pageParam && (
        <PropField label={t('props.select.pageParam', { defaultValue: 'Writes page parameter (URL, ${param.<name>})' })}>
          <input type="text" value={p.pageParam || ''} placeholder="modelResultId" onChange={event => update('pageParam', event.target.value.trim())} />
        </PropField>
      )}
      {children}
    </PropSection>
  );
};
