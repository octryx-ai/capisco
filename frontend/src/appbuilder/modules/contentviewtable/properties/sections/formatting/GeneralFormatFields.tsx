import React from 'react';
import { useTranslation } from 'react-i18next';
import { ColorField, PropField, PropGroup, PropRow, SegmentedControl, ToggleField } from '../../../../../components/props';
import { FONT_SIZES } from '../../valueTypes';
import type { FormattingBlockProps } from './types';

type Alignment = 'left' | 'center' | 'right';

/** Text style of the row whatever its type: emphasis, colours, size, alignment, padding. */
export const GeneralFormatFields: React.FC<FormattingBlockProps> = ({ formatting, onUpdate }) => {
  const { t } = useTranslation();
  return (
    <PropGroup title={t('props.contentViewTable.generalFormatting', { defaultValue: 'General Formatting' })}>
      <PropRow cols={3}>
        <ToggleField
          label={t('props.contentViewTable.bold', { defaultValue: 'Bold' })}
          checked={!!formatting.bold}
          onChange={checked => onUpdate({ bold: checked })}
        />
        <ToggleField
          label={t('props.contentViewTable.italic', { defaultValue: 'Italic' })}
          checked={!!formatting.italic}
          onChange={checked => onUpdate({ italic: checked })}
        />
        <ToggleField
          label={t('props.contentViewTable.underline', { defaultValue: 'Underline' })}
          checked={!!formatting.underline}
          onChange={checked => onUpdate({ underline: checked })}
        />
      </PropRow>
      <PropRow>
        <ColorField
          label={t('props.contentViewTable.textColor', { defaultValue: 'Text Color' })}
          value={formatting.textColor || ''}
          fallback="#000000"
          onChange={value => onUpdate({ textColor: value })}
        />
        <ColorField
          label={t('props.contentViewTable.backgroundColor', { defaultValue: 'Background Color' })}
          value={formatting.backgroundColor || ''}
          fallback="#ffffff"
          onChange={value => onUpdate({ backgroundColor: value })}
        />
        <PropField label={t('props.contentViewTable.fontSize', { defaultValue: 'Font Size' })}>
          <select value={formatting.fontSize || '14px'} onChange={event => onUpdate({ fontSize: event.target.value })}>
            {FONT_SIZES.map(size => (
              <option key={size.value} value={size.value}>
                {t(`props.contentViewTable.${size.key}`, { defaultValue: size.fallback })}
              </option>
            ))}
          </select>
        </PropField>
        <PropField label={t('props.contentViewTable.padding', { defaultValue: 'Padding' })}>
          <input
            type="text"
            className="apb-prop-mono"
            value={formatting.padding || '12px 16px'}
            placeholder={t('props.contentViewTable.eGPxPx', { defaultValue: 'e.g., 12px 16px' })}
            onChange={event => onUpdate({ padding: event.target.value })}
          />
        </PropField>
      </PropRow>
      <SegmentedControl<Alignment>
        label={t('props.contentViewTable.alignment', { defaultValue: 'Alignment' })}
        value={formatting.alignment || 'left'}
        onChange={value => onUpdate({ alignment: value })}
        options={[
          { value: 'left', label: t('props.contentViewTable.left', { defaultValue: 'Left' }) },
          { value: 'center', label: t('props.contentViewTable.center', { defaultValue: 'Center' }) },
          { value: 'right', label: t('props.contentViewTable.right', { defaultValue: 'Right' }) }
        ]}
      />
    </PropGroup>
  );
};
