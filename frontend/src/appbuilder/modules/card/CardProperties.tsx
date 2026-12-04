import React from 'react';
import { Palette, Smile, Type } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { BindingInput } from '../../components/common/BindingInput';
import { ColorField, displayText, IconField, PropField, PropRow, PropSection, PropTitleSlot, ToggleField, translationHint } from '../../components/props';

/** Card: header texts, body (the frame's content field) and footer, icon, frame look. */
export const CardProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const updateProperty = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  const bodyIsHtml = String(props.bodyIsHtml ?? 'true') === 'true';
  const number = (key: string, label: string, placeholder: string, unit?: string) => (
    <PropField label={label} unit={unit}>
      <input type="number" value={props[key] ?? ''} placeholder={placeholder} onChange={event => updateProperty(key, event.target.value)} />
    </PropField>
  );

  return <>
    <PropSection id="card.content" defaultOpen icon={<Type />} title={t('props.panel.content', { defaultValue: 'Content' })}
      summary={[displayText(props.title, t as any), displayText(props.subtitle, t as any)].filter(Boolean).join(' · ')}>
      <PropField label={t('props.common.titleWithTKeyAndPlaceholders', { defaultValue: 'Title ("t:key" for i18n, placeholders allowed)' })}
        hint={translationHint(props.title, t as any) || undefined}>
        <BindingInput value={props.title || ''} onChange={next => updateProperty('title', next)} />
      </PropField>
      <PropField label={t('props.common.subtitle', { defaultValue: 'Subtitle' })}>
        <BindingInput value={props.subtitle || ''} onChange={next => updateProperty('subtitle', next)} />
      </PropField>
      <PropTitleSlot />
      <ToggleField label={t('props.renderBodyHtml', { defaultValue: 'Render the body as HTML (sanitised)' })} checked={bodyIsHtml}
        onChange={checked => updateProperty('bodyIsHtml', checked ? 'true' : 'false')} />
      <PropField label={t('props.card.footer', { defaultValue: 'Footer' })}>
        <BindingInput value={props.footer || ''} onChange={next => updateProperty('footer', next)} />
      </PropField>
    </PropSection>
    <PropSection id="card.icon" icon={<Smile />} title={t('props.card.sectionIcon', { defaultValue: 'Icon' })}
      summary={props.icon || t('props.panel.none', { defaultValue: 'None' })}>
      <IconField label={t('props.card.iconName', { defaultValue: 'Icon' })} value={props.icon || ''} placeholder="ShoppingCart"
        hint={t('props.card.iconHint', { defaultValue: 'Lucide name ("ShoppingCart") or Font Awesome class ("far fa-user").' })}
        onChange={next => updateProperty('icon', next)} />
      <PropRow>
        <ColorField label={t('props.common.iconColor', { defaultValue: 'Icon colour' })} value={props.iconColor || ''} fallback="#2f5ba8"
          onChange={next => updateProperty('iconColor', next)} />
        {number('iconSize', t('props.common.iconSize', { defaultValue: 'Icon size' }), '20', 'px')}
      </PropRow>
    </PropSection>
    <PropSection id="card.appearance" icon={<Palette />} title={t('props.panel.appearance', { defaultValue: 'Appearance' })}
      summary={[props.shadow || 'none', props.background, props.radius ? `${props.radius} px` : ''].filter(Boolean).join(' · ')}>
      <PropField label={t('props.card.shadow', { defaultValue: 'Shadow' })}>
        <select value={props.shadow || 'none'} onChange={event => updateProperty('shadow', event.target.value)}>
          <option value="none">{t('props.common.optNone', { defaultValue: 'None' })}</option>
          <option value="sm">{t('props.common.optSmall', { defaultValue: 'Small' })}</option>
          <option value="md">{t('props.common.optMedium', { defaultValue: 'Medium' })}</option>
          <option value="lg">{t('props.common.optLarge', { defaultValue: 'Large' })}</option>
        </select>
      </PropField>
      <PropRow>
        {number('borderWidth', t('props.card.borderWidth', { defaultValue: 'Border width' }), '1', 'px')}
        <ColorField label={t('props.card.borderColor', { defaultValue: 'Border colour' })} value={props.borderColor || ''} fallback="#e8e9ec"
          onChange={next => updateProperty('borderColor', next)} />
      </PropRow>
      <PropRow>
        {number('radius', t('props.common.radius', { defaultValue: 'Radius' }), t('props.card.radiusTheme', { defaultValue: 'Theme' }), 'px')}
        {number('padding', t('props.common.padding', { defaultValue: 'Padding' }), '16', 'px')}
      </PropRow>
      <ColorField label={t('props.common.background', { defaultValue: 'Background' })} value={props.background || ''} fallback="#ffffff"
        onChange={next => updateProperty('background', next)} />
    </PropSection>
  </>;
};
