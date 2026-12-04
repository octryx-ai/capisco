import React from 'react';
import { Database, Palette, Type } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { usePageQueryNames } from '../../hooks/usePageData';
import { BindingInput } from '../../components/common/BindingInput';
import {
  ColorField,
  displayText,
  JsonListEditor,
  PropField,
  PropRow,
  PropSection,
  PropTitleSlot,
  SegmentedControl,
  ToggleField,
  translationHint
} from '../../components/props';
import { parseJsonList } from '../../components/props/list/jsonList';

/** Progress: label and value (fixed or from a page query), bar/ring look, colour thresholds. */
export const ProgressProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const queryNames = usePageQueryNames();
  const props = component.properties || {};
  const isRing = String(props.variant || 'bar') === 'ring';
  const updateProperty = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  const number = (key: string, label: string, placeholder: string) => (
    <PropField label={label} unit="px">
      <input type="number" value={props[key] ?? ''} placeholder={placeholder} onChange={event => updateProperty(key, event.target.value)} />
    </PropField>
  );
  const thresholds = parseJsonList(props.thresholds || '');

  return (
    <>
      <PropSection
        id="progress.value"
        defaultOpen
        icon={<Type />}
        title={t('props.panel.content', { defaultValue: 'Content' })}
        summary={[
          displayText(props.label, t as any),
          props.queryName ? `${props.queryName} · ${props.valueField || ''}` : `${props.value ?? ''} / ${props.max || 100}`
        ]
          .filter(Boolean)
          .join(' · ')}
      >
        <PropField
          label={t('props.common.labelOptionalWithTKey', { defaultValue: 'Label (optional, "t:key" for i18n)' })}
          hint={translationHint(props.label, t as any) || undefined}
        >
          <BindingInput value={props.label || ''} onChange={next => updateProperty('label', next)} />
        </PropField>
        <PropRow>
          <PropField label={t('props.progress.value', { defaultValue: 'Value (placeholders allowed)' })}>
            <BindingInput value={props.value ?? ''} onChange={next => updateProperty('value', next)} />
          </PropField>
          <PropField label={t('props.common.aggMax', { defaultValue: 'Maximum' })}>
            <input type="text" value={props.max ?? ''} placeholder="100" onChange={event => updateProperty('max', event.target.value)} />
          </PropField>
        </PropRow>
        <PropTitleSlot />
      </PropSection>
      <PropSection
        id="progress.data"
        icon={<Database />}
        title={t('props.panel.data', { defaultValue: 'Data' })}
        summary={
          props.queryName
            ? [props.queryName, props.valueField, props.maxField].filter(Boolean).join(' · ')
            : t('props.stat.summaryStatic', { defaultValue: 'Fixed value' })
        }
      >
        <PropField label={t('props.common.pageQueryOptional', { defaultValue: 'Page query (optional)' })}>
          <select value={props.queryName || ''} onChange={event => updateProperty('queryName', event.target.value)}>
            <option value="">{t('props.common.optionNone', { defaultValue: '-- none --' })}</option>
            {queryNames.map(name => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            {props.queryName && !queryNames.includes(props.queryName) && <option value={props.queryName}>{props.queryName}</option>}
          </select>
        </PropField>
        <PropRow>
          <PropField label={t('props.common.valueFieldOfQuery', { defaultValue: 'Value field of the query' })}>
            <input type="text" value={props.valueField || ''} onChange={event => updateProperty('valueField', event.target.value)} />
          </PropField>
          <PropField label={t('props.progress.maxFieldOfQuery', { defaultValue: 'Maximum field of the query' })}>
            <input type="text" value={props.maxField || ''} onChange={event => updateProperty('maxField', event.target.value)} />
          </PropField>
        </PropRow>
      </PropSection>
      <PropSection
        id="progress.appearance"
        icon={<Palette />}
        title={t('props.panel.appearance', { defaultValue: 'Appearance' })}
        summary={[
          isRing ? t('props.progress.ring', { defaultValue: 'Ring' }) : t('props.progress.bar', { defaultValue: 'Bar' }),
          thresholds.rows.length ? t('props.progress.summaryThresholds', { defaultValue: '{{count}} thresholds', count: thresholds.rows.length }) : props.color
        ]
          .filter(Boolean)
          .join(' · ')}
      >
        <SegmentedControl
          label={t('props.common.display', { defaultValue: 'Display' })}
          value={isRing ? 'ring' : 'bar'}
          onChange={value => updateProperty('variant', value)}
          options={[
            { value: 'bar', label: t('props.progress.bar', { defaultValue: 'Bar' }) },
            { value: 'ring', label: t('props.progress.ring', { defaultValue: 'Ring' }) }
          ]}
        />
        <ToggleField
          label={t('props.progress.showPercent', { defaultValue: 'Show percentage' })}
          checked={String(props.showPercent ?? 'true') === 'true'}
          onChange={checked => updateProperty('showPercent', checked ? 'true' : 'false')}
        />
        {isRing ? (
          <PropRow>
            {number('ringSize', t('props.progress.ringSizeLabel', { defaultValue: 'Ring size' }), '96')}
            {number('ringThickness', t('props.progress.ringThicknessLabel', { defaultValue: 'Ring thickness' }), '10')}
          </PropRow>
        ) : (
          number('barHeight', t('props.progress.barHeightLabel', { defaultValue: 'Bar height' }), '10')
        )}
        <PropRow>
          <ColorField
            label={t('props.progress.color', { defaultValue: 'Colour (fallback without thresholds)' })}
            value={props.color || ''}
            fallback="#2f5ba8"
            onChange={next => updateProperty('color', next)}
          />
          <ColorField
            label={t('props.progress.trackColor', { defaultValue: 'Background of the scale' })}
            value={props.trackColor || ''}
            fallback="#e8e9ec"
            onChange={next => updateProperty('trackColor', next)}
          />
        </PropRow>
        <JsonListEditor
          label={t('props.panel.thresholdsList', { defaultValue: 'Thresholds' })}
          value={props.thresholds || ''}
          onChange={json => updateProperty('thresholds', json)}
          newRow={() => ({ max: 100, color: '' })}
          columns={[
            { key: 'max', label: t('props.panel.colMax', { defaultValue: 'Up to' }), type: 'number' },
            { key: 'color', label: t('props.panel.colColour', { defaultValue: 'Colour' }), type: 'color' }
          ]}
        />
      </PropSection>
    </>
  );
};
