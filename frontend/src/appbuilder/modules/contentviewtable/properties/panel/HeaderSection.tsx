import React from 'react';
import { PanelTop } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField, PropRow, PropSection, SegmentedControl, ToggleField } from '../../../../components/props';
import { headerSummary } from '../contentViewTableSummaries';
import type { StyleSectionProps } from './types';

type HeaderMode = 'default' | 'hide' | 'custom';

/** The "Field / Value" header row above the label/value pairs. */
export const HeaderSection: React.FC<StyleSectionProps> = ({ style, onUpdateStyle }) => {
  const { t } = useTranslation();
  const mode: HeaderMode = style.headerFormatMode || 'default';
  return (
    <PropSection
      id="cvt.header"
      icon={<PanelTop />}
      title={t('props.contentViewTable.sectionHeaderRow', { defaultValue: 'Header row' })}
      summary={headerSummary(style, t as any)}
    >
      <ToggleField
        label={t('props.contentViewTable.showTableHeaderRow', { defaultValue: 'Show table header row' })}
        checked={style.showHeader !== false}
        onChange={checked => onUpdateStyle({ ...style, showHeader: checked })}
      />
      <SegmentedControl<HeaderMode>
        label={t('props.contentViewTable.headerFormat', { defaultValue: 'Header Format' })}
        value={mode}
        onChange={value => onUpdateStyle({ ...style, headerFormatMode: value })}
        options={[
          { value: 'default', label: t('props.contentViewTable.headerModeDefault', { defaultValue: 'Field / Value' }) },
          { value: 'hide', label: t('props.contentViewTable.headerModeHide', { defaultValue: 'Hidden' }) },
          { value: 'custom', label: t('props.contentViewTable.headerModeCustom', { defaultValue: 'Own titles' }) }
        ]}
      />
      {mode === 'custom' && (
        <PropRow>
          <PropField label={t('props.contentViewTable.labelHeaderTitle', { defaultValue: 'Label Header Title' })}>
            <input
              type="text"
              value={style.labelHeaderTitle || 'Field'}
              onChange={event => onUpdateStyle({ ...style, labelHeaderTitle: event.target.value })}
            />
          </PropField>
          <PropField label={t('props.contentViewTable.valueHeaderTitle', { defaultValue: 'Value Header Title' })}>
            <input
              type="text"
              value={style.valueHeaderTitle || 'Value'}
              onChange={event => onUpdateStyle({ ...style, valueHeaderTitle: event.target.value })}
            />
          </PropField>
        </PropRow>
      )}
    </PropSection>
  );
};
