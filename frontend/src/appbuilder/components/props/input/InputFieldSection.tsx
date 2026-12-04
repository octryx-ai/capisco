import React from 'react';
import { TextCursorInput } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BindingInput } from '../../common/BindingInput';
import { displayText, translationHint } from '../displayText';
import { PropField } from '../PropField';
import { PropSection } from '../PropSection';
import { ToggleField } from '../ToggleField';
import { PropTitleSlot } from '../frameContext';
import { InputUpdate, isOn } from './inputSettings';

type Flag = 'required' | 'readOnly' | 'disabled';

export interface InputFieldSectionProps {
  /** Section key, e.g. "input.field". */
  id: string;
  p: Record<string, any>;
  update: InputUpdate;
  /** Label, placeholder and hint with {{ }} autocomplete (the widget resolves bindings in them). */
  binding?: boolean;
  /** Show the placeholder field; a string is the widget's own label for it. */
  placeholder?: boolean | string;
  /** Show the hint-text field (default on). */
  help?: boolean;
  flags?: Flag[];
  /** The widget's wording of "required" (e.g. "must be ticked"). */
  requiredLabel?: string;
  /** Widget-specific settings of the field (validation, bounds ...), between texts and flags. */
  children?: React.ReactNode;
}

/**
 * "Field" card of an input widget: what the user sees around the control -
 * label, placeholder, hint - the widget's own field settings, and whether it is
 * required, read-only or disabled. Writes label / placeholder / helpText /
 * required / readOnly / disabled, as the panels did before.
 */
export const InputFieldSection: React.FC<InputFieldSectionProps> = ({
  id,
  p,
  update,
  binding = false,
  placeholder = false,
  help = true,
  flags = ['required', 'disabled'],
  requiredLabel,
  children
}) => {
  const { t } = useTranslation();
  const text = (key: string, label: React.ReactNode, hint?: React.ReactNode, fallback?: string) => (
    <PropField label={label} hint={hint}>
      {binding ? (
        <BindingInput value={String(p[key] ?? '')} placeholder={fallback} onChange={next => update(key, next)} />
      ) : (
        <input type="text" value={String(p[key] ?? '')} placeholder={fallback} onChange={event => update(key, event.target.value)} />
      )}
    </PropField>
  );
  const flagLabel: Record<Flag, string> = {
    required: requiredLabel || t('props.common.required', { defaultValue: 'Required field' }),
    readOnly: t('props.common.readOnly', { defaultValue: 'Read only' }),
    disabled: t('props.common.disabled', { defaultValue: 'Disabled' })
  };
  const summary = [
    displayText(p.label, t as any),
    isOn(p.required) ? t('props.panel.summaryRequired', { defaultValue: 'required' }) : '',
    isOn(p.disabled) ? flagLabel.disabled : isOn(p.readOnly) ? flagLabel.readOnly : ''
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <PropSection id={id} defaultOpen icon={<TextCursorInput />} title={t('props.panel.fieldSection', { defaultValue: 'Field' })} summary={summary}>
      {text(
        'label',
        t('props.common.labelWithTranslation', { defaultValue: 'Label ("t:key" for translation)' }),
        translationHint(p.label, t as any) || undefined
      )}
      {placeholder && text('placeholder', typeof placeholder === 'string' ? placeholder : t('props.common.placeholder', { defaultValue: 'Placeholder' }))}
      {help && text('helpText', t('props.common.hintText', { defaultValue: 'Hint text' }))}
      {children}
      {flags.map(flag => (
        <ToggleField key={flag} label={flagLabel[flag]} checked={isOn(p[flag])} onChange={checked => update(flag, checked)} />
      ))}
      {/* The frame's internal title (detail-group title, panel header); not shown by the widget. */}
      <PropTitleSlot />
    </PropSection>
  );
};
