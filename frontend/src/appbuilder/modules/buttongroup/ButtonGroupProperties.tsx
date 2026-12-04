import React from 'react';
import { MousePointerClick, Palette } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { JsonListEditor, PropField, PropRow, PropSection, PropTitleSlot, SegmentedControl, ToggleField } from '../../components/props';
import { parseJsonList } from '../../components/props/list/jsonList';

/** Button group: the buttons and the event a click fires, layout. */
export const ButtonGroupProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const updateProperty = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  const buttons = parseJsonList(props.buttons || '');
  const align = props.align === 'center' || props.align === 'right' ? props.align : 'left';
  const fullWidth = String(props.fullWidth ?? 'false') === 'true';

  return (
    <>
      <PropSection
        id="buttongroup.buttons"
        defaultOpen
        icon={<MousePointerClick />}
        title={t('props.panel.buttonsList', { defaultValue: 'Buttons' })}
        summary={[
          buttons.invalid
            ? t('props.common.jsonUnreadable', { defaultValue: 'JSON cannot be read' })
            : buttons.rows
                .map(row => row.label || row.id)
                .filter(Boolean)
                .join(', '),
          props.eventName
        ]
          .filter(Boolean)
          .join(' · ')}
      >
        <JsonListEditor
          label={t('props.panel.buttonsList', { defaultValue: 'Buttons' })}
          value={props.buttons || ''}
          onChange={json => updateProperty('buttons', json)}
          newRow={() => ({ id: '', label: '', action: '' })}
          rowsOpen={false}
          hint={t('props.buttongroup.rolesHint', {
            defaultValue: 'visibleRoles empty = visible to everyone. target is put into the event detail (e.g. a modal id).'
          })}
          columns={[
            { key: 'id', label: 'ID' },
            { key: 'label', label: t('props.panel.colLabel', { defaultValue: 'Label' }) },
            { key: 'action', label: t('props.panel.colAction', { defaultValue: 'Action' }) },
            { key: 'icon', label: t('props.common.icon', { defaultValue: 'Icon' }), omitEmpty: true },
            { key: 'bgColor', label: t('props.common.backgroundColor', { defaultValue: 'Background colour' }), type: 'color', omitEmpty: true },
            { key: 'textColor', label: t('props.common.textColor', { defaultValue: 'Text colour' }), type: 'color', omitEmpty: true },
            { key: 'visibleRoles', label: t('visibility.visibleForRoles', { defaultValue: 'Visible for roles' }), omitEmpty: true, wide: true }
          ]}
        />
        <PropField label={t('props.buttongroup.clickEvent', { defaultValue: 'Event name on a click' })}>
          <input
            type="text"
            value={props.eventName || ''}
            placeholder="appbuilder-button-action"
            onChange={event => updateProperty('eventName', event.target.value)}
          />
        </PropField>
        <PropTitleSlot />
      </PropSection>
      <PropSection
        id="buttongroup.layout"
        icon={<Palette />}
        title={t('props.panel.appearance', { defaultValue: 'Appearance' })}
        summary={[align, props.size || 'md', fullWidth ? t('props.buttongroup.summaryFull', { defaultValue: 'full width' }) : ''].filter(Boolean).join(' · ')}
      >
        <SegmentedControl
          label={t('props.common.alignment', { defaultValue: 'Alignment' })}
          value={align}
          onChange={value => updateProperty('align', value)}
          options={[
            { value: 'left', label: t('props.common.alignLeft', { defaultValue: 'Left' }) },
            { value: 'center', label: t('props.common.alignCenter', { defaultValue: 'Centre' }) },
            { value: 'right', label: t('props.common.alignRight', { defaultValue: 'Right' }) }
          ]}
        />
        <PropRow>
          <PropField label={t('props.common.size', { defaultValue: 'Size' })}>
            <select value={props.size || 'md'} onChange={event => updateProperty('size', event.target.value)}>
              <option value="sm">{t('props.common.optSmall', { defaultValue: 'Small' })}</option>
              <option value="md">{t('props.common.optMedium', { defaultValue: 'Medium' })}</option>
              <option value="lg">{t('props.common.optLarge', { defaultValue: 'Large' })}</option>
            </select>
          </PropField>
          <PropField label={t('props.common.gap', { defaultValue: 'Gap' })} unit="px">
            <input type="number" value={props.gap ?? ''} placeholder="8" onChange={event => updateProperty('gap', event.target.value)} />
          </PropField>
        </PropRow>
        <ToggleField
          label={t('props.buttongroup.fullWidth', { defaultValue: 'Spread the buttons over the full width' })}
          checked={fullWidth}
          onChange={checked => updateProperty('fullWidth', checked ? 'true' : 'false')}
        />
      </PropSection>
    </>
  );
};
