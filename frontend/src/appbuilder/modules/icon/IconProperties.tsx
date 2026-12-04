import React from 'react';
import { useTranslation } from 'react-i18next';
import { MousePointerClick, Shapes, SlidersHorizontal } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, FieldItem, SpecSection } from '../../components/props';
import { iconNameField, joinSet } from '../../components/props/fields/specs/analyticsB';

/** A single icon (name or ${placeholder}) with size, colour, caption, tooltip and an optional click event. */
export const IconProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const card = { component, containerId, onUpdateComponent };
  const set = (key: string, value: unknown) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });

  const content: FieldItem[] = [
    iconNameField(set, 'icon', t('props.common.icon', { defaultValue: 'Icon' }), {
      placeholder: 'ShieldAlert / FaShoppingCart / fas fa-shopping-card',
      hint: t('props.icon.nameHint', { defaultValue: 'Lucide, react-icons and FontAwesome names are supported. Placeholders like ${icon_name} are allowed.' })
    }),
    iconNameField(set, 'fallbackIcon', t('props.icon.fallback', { defaultValue: 'Fallback icon (when it cannot be found)' }), { placeholder: 'HelpCircle' }),
    { key: 'label', label: t('props.icon.caption', { defaultValue: 'Caption next to the icon (optional, "t:key" possible)' }) },
    { key: 'tooltip', label: t('props.icon.tooltip', { defaultValue: 'Tooltip (optional, "t:key" possible)' }) }
  ];
  const display: FieldItem[] = [
    {
      kind: 'row',
      items: [
        { key: 'size', label: t('props.icon.size', { defaultValue: 'Size' }), unit: 'px', placeholder: '24' },
        { kind: 'color', key: 'color', label: t('props.common.color', { defaultValue: 'Colour' }), fallback: '#4a5058' }
      ]
    }
  ];
  const interaction: FieldItem[] = [
    {
      key: 'clickEvent',
      label: t('props.common.clickEventOptional', { defaultValue: 'Click event (optional)' }),
      placeholder: t('props.icon.clickEventPlaceholder', { defaultValue: 'e.g. open-detail' }),
      hint: t('props.icon.clickEventHint', { defaultValue: 'Fires a CustomEvent of that name with detail = { componentId, data }.' })
    }
  ];

  return (
    <>
      <DataSourceSection
        id="icon.data"
        {...card}
        datasets={datasets}
        selectionSource
        labels={{
          pageQueryNone: t('props.common.optionNoneUseSelection', { defaultValue: '-- none (use the selection) --' }),
          pageQuery: t('props.common.pageQueryAsContext', { defaultValue: 'Page query as data context (optional)' }),
          sql: t('props.common.sqlQueryFallbackFirstRow', { defaultValue: 'SQL query (fallback, first row)' }),
          selectionSource: t('props.common.selectionSourceGlobal', { defaultValue: 'Selection source (global variable)' })
        }}
      />
      <SpecSection
        id="icon.fields"
        defaultOpen
        titleSlot
        icon={<Shapes />}
        title={t('props.panel.content', { defaultValue: 'Content' })}
        items={content}
        {...card}
        summary={p => joinSet(p.icon, p.label)}
      />
      <SpecSection
        id="icon.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        {...card}
        summary={p => joinSet(`${p.size || '24'} px`, p.color)}
      />
      <SpecSection
        id="icon.interaction"
        icon={<MousePointerClick />}
        title={t('props.panel.interactionSection', { defaultValue: 'Interaction' })}
        items={interaction}
        {...card}
        summary={p => p.clickEvent || t('props.panel.none', { defaultValue: 'None' })}
      />
    </>
  );
};
