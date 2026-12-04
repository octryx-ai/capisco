import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ContainerComponent } from '../../../types';
import type { ContentFieldOptions } from '../../../modules/registry';
import { BindingInput } from '../../common/BindingInput';
import { PropField } from '../../props/PropField';
import { translationHint } from '../../props/displayText';

const CODE_STYLE: React.CSSProperties = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 'var(--apb-text-label)' };

/**
 * The one field that edits component.content, presented the way the widget
 * asks for (label, multi-line, bindings). Same id as before, so links into the
 * panel keep working.
 */
export const TitleField: React.FC<{
  component: ContainerComponent;
  options?: ContentFieldOptions;
  onChange: (content: string) => void;
}> = ({ component, options = {}, onChange }) => {
  const { t } = useTranslation();
  const { label, hint, placeholder } = options.texts
    ? options.texts(t as (key: string, options?: Record<string, unknown>) => string)
    : { label: t('properties.titleText', { defaultValue: 'Title/Text' }), hint: undefined, placeholder: undefined };
  const value = component.content || '';
  const style = options.code ? CODE_STYLE : undefined;
  const control = options.binding
    ? <BindingInput value={value} onChange={onChange} placeholder={placeholder}
      multiline={options.multiline} rows={options.rows} style={style} />
    : options.multiline
      ? <textarea value={value} rows={options.rows || 3} placeholder={placeholder} style={style}
        onChange={event => onChange(event.target.value)} />
      : <input type="text" value={value} placeholder={placeholder} onChange={event => onChange(event.target.value)} />;
  // A "t:" title: show which key it is and how it reads, the way the viewer resolves it.
  const keyHint = translationHint(value, t as any);
  const fullHint = [keyHint, hint].filter(Boolean).join(' — ');
  return <PropField id={`properties-content-${component.id}`} label={label} hint={fullHint || undefined}>{control}</PropField>;
};
